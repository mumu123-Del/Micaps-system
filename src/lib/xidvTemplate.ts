// Parse references without instantiating Java objects.
function parseDocument(text: string) {
  if (text.length > 4194304 || /<!DOCTYPE|<!ENTITY/i.test(text)) throw Error('模板过大或包含外部声明');
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw Error('XML 格式错误');
  return doc;
}
// Independent of data decoding: a native control can omit its parameter and surface value.
export function visibilityEditor(text: string) {
  const doc = parseDocument(text);
  const controls = Array.from(
    doc.querySelectorAll('object[class="ucar.unidata.idv.control.ThreeDSurfaceControl"]'),
  );
  if (!controls.length || controls.length > 64) throw Error('需要 1–64 个等值面');
  const layers = controls.map((el, i) => {
    const props = el.querySelectorAll(':scope > property[name="DisplayVisibility"]');
    const node = props[0]?.firstElementChild;
    if (
      props.length > 1 ||
      (props.length &&
        (!node ||
          node.tagName !== 'boolean' ||
          props[0].children.length !== 1 ||
          node.attributes.length ||
          node.children.length ||
          !['true', 'false'].includes(node.textContent?.trim() ?? '')))
    )
      throw Error('可见性属性有歧义');
    const name =
      el.querySelector(':scope > property[name="ParamName"] > string')?.textContent ||
      el.querySelector(':scope > property[name="UniqueId"] > string')?.textContent ||
      '未命名';
    const ids = el.querySelectorAll(':scope > property[name="UniqueId"] > string');
    const id = ids.length === 1 ? (ids[0].textContent ?? '') : '';
    return { id, name: `${i + 1} · ${name}`, visible: node?.textContent?.trim() !== 'false' };
  });
  return {
    layers,
    exportXml(flags: boolean[], utc?: number) {
      if (flags.length !== layers.length) throw Error();
      const copy = doc.cloneNode(true) as Document;
      const targets = copy.querySelectorAll('object[class="ucar.unidata.idv.control.ThreeDSurfaceControl"]');
      layers.forEach(({ visible }, i) => {
        if (flags[i] === visible) return;
        let prop = targets[i].querySelector(':scope > property[name="DisplayVisibility"]');
        if (!prop) {
          prop = copy.createElement('property');
          prop.setAttribute('name', 'DisplayVisibility');
          prop.append(copy.createElement('boolean'));
          targets[i].append(prop);
        }
        prop.firstElementChild!.textContent = String(flags[i]);
      });
      if (utc !== undefined) {
        if (!Number.isSafeInteger(utc) || Math.abs(utc) >= 1e15) throw Error();
        for (const child of Array.from(copy.childNodes))
          if (child.nodeType === 8 && child.nodeValue?.startsWith('MICAPS-UTC-MS:')) child.remove();
        copy.insertBefore(copy.createComment(`MICAPS-UTC-MS:${utc}`), copy.documentElement);
      }
      return new XMLSerializer().serializeToString(copy);
    },
  };
}
export function readWorkspace(text: string) {
  const doc = parseDocument(text);
  function single(selector: string) {
    const a = doc.querySelectorAll(selector);
    if (a.length !== 1) throw Error('需要唯一的明文视图矩阵');
    return a[0];
  }
  const sources = Array.from(
    doc.querySelectorAll('object[class="ucar.unidata.data.grid.GeoGridDataSource"]'),
  );
  const layers = Array.from(
    doc.querySelectorAll('object[class="ucar.unidata.idv.control.ThreeDSurfaceControl"]'),
  );
  if (!layers.length || layers.length > 64 || !sources.length || sources.length > 64)
    throw Error('需要 1–64 个格点源和等值面');
  const ids = new Map<string, Element>();
  for (const e of doc.querySelectorAll('[id]')) {
    const id = e.getAttribute('id')!;
    if (ids.has(id)) throw Error('重复对象编号');
    ids.set(id, e);
  }
  function resolve(e: Element) {
    const ref = e.getAttribute('idref');
    if (ref === null) return e;
    const target = ids.get(ref);
    if (!target || target.hasAttribute('idref')) throw Error('无效引用');
    return target;
  }
  function binding(layer: Element) {
    const choices = layer.querySelectorAll(
      ':scope > property:is([name="DataChoices"],[name="InitDataChoices"]) > *',
    );
    if (!choices.length && layers.length === 1 && sources.length === 1) return sources[0];
    if (choices.length !== 1) throw Error('图层数据选择不唯一');
    const list = resolve(choices[0]);
    const items = list.matches('[class="ucar.unidata.data.DirectDataChoice"]')
      ? [list]
      : Array.from(list.querySelectorAll(':scope > method[name="add"] > *'), resolve);
    if (items.length !== 1 || !items[0].matches('[class="ucar.unidata.data.DirectDataChoice"]'))
      throw Error('需要单个直接变量引用');
    const links = items[0].querySelectorAll(':scope > property[name="DataSource"] > *');
    if (links.length !== 1) throw Error('图层来源不明确');
    const source = resolve(links[0]);
    if (!sources.includes(source)) throw Error('未知来源');
    return source;
  }
  const matrix = single(
    'object[class="ucar.unidata.idv.MapViewManager"] > property[name="DisplayMatrix"] > parray[class="double"]',
  );
  function readLayer(layer: Element) {
    const src = binding(layer);
    const paths = src.querySelectorAll(':scope > property[name="Sources"] string');
    if (paths.length !== 1) throw Error('数据源路径不唯一');
    const source = paths[0];
    for (const name of ['SurfaceValue', 'DisplayUnitName', 'ParamName'])
      if (layer.querySelectorAll(`:scope > property[name="${name}"]`).length !== 1)
        throw Error('缺少或重复显示属性');
    const level = layer.querySelector(':scope > property[name="SurfaceValue"] > double');
    const unit = layer.querySelector(':scope > property[name="DisplayUnitName"] > string')?.textContent;
    const variable = layer.querySelector(':scope > property[name="ParamName"] > string')?.textContent;
    const path = source.textContent?.trim() ?? '';
    const match =
      /^https:\/\/thredds\.ucar\.edu\/thredds\/dodsC\/grib\/NCEP\/GFS\/Global_0p25deg\/GFS_Global_0p25deg_(\d{4})(\d\d)(\d\d)_(00|06|12|18)00\.grib2$/.exec(
        path,
      );
    if (
      !match ||
      !level?.textContent?.trim() ||
      !Number.isFinite(Number(level.textContent)) ||
      !variable ||
      !unit
    )
      throw Error('需要明确的 UCAR GFS 起报、变量、显示单位与等值面值');
    const run = `${match[1]}-${match[2]}-${match[3]}T${match[4]}:00:00Z`;
    const m = (matrix.textContent ?? '').split(',').map((v) => (v.trim() ? Number(v) : NaN));
    if (m.length !== 16 || !m.every(Number.isFinite)) throw Error('需要 16 项明文显示矩阵');
    const scale = Math.hypot(m[0], m[1]);
    const yaw = Math.atan2(m[1], m[0]),
      pitch = Math.atan2(m[6], m[10]);
    function basis(a: number, b: number) {
      const c = Math.cos(a),
        s = Math.sin(a),
        u = Math.cos(b),
        v = Math.sin(b);
      return [c, s, 0, -u * s, u * c, v, v * s, -v * c, u].map((x) => x * scale);
    }
    const idx = [0, 1, 2, 4, 5, 6, 8, 9, 10];
    if (
      scale < 1e-6 ||
      pitch < 0 ||
      pitch > Math.PI ||
      basis(yaw, pitch).some((v, i) => Math.abs(v - m[idx[i]]) > 1e-5 * scale)
    )
      throw Error('暂不支持含滚转、剪切或非均匀缩放的视角');
    return {
      sourceId: src.getAttribute('id') ?? '单源',
      variable,
      unit,
      run,
      value: Number(level.textContent),
      yaw: (yaw * 180) / Math.PI,
      tilt: 90 - (pitch * 180) / Math.PI,
      exportXml(a: number, t: number, value: number) {
        if (![a, t, value].every(Number.isFinite)) throw Error();
        basis((a * Math.PI) / 180, ((90 - t) * Math.PI) / 180).forEach((v, i) => (m[idx[i]] = v));
        matrix.textContent = m.join(',');
        level.textContent = String(value);
        return new XMLSerializer().serializeToString(doc);
      },
    };
  }
  return {
    xml: () => new XMLSerializer().serializeToString(doc),
    layers: layers.map(readLayer),
    select(index: number) {
      if (!layers[index]) throw Error();
      return readLayer(layers[index]);
    },
  };
}
export function readTemplate(text: string) {
  const ws = readWorkspace(text);
  if (ws.layers.length !== 1) throw Error('请指定图层');
  return ws.select(0);
}
