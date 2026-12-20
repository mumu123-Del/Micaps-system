'use client';
import { CLOUD_STEPS } from '@/lib/cloudGrid';
import { RADAR_SITES } from '@/lib/nexradGrid';
import { WORKSTATION_FIELDS, WORKSTATION_FIELD_GROUPS, type BaseWeatherOptions } from '@/lib/workstationFields';

export default function BaseWeatherControls({ value, onChange }: { value: BaseWeatherOptions; onChange: (v: BaseWeatherOptions)=>void }) {
  return <section className="space-y-2 border-b border-slate-700 p-2 text-[11px]">
    <h3 className="font-semibold text-sky-200">基础天气选择 · 完整74图层</h3>
    <label className="block">基础要素 <select aria-label="工作台基础要素" className="w-full bg-slate-900 p-1" value={value.field} onChange={e=>onChange({...value,field:e.target.value as BaseWeatherOptions['field']})}>
      <option value="none">原 MICAPS 分析场</option>{WORKSTATION_FIELD_GROUPS.map(g=><optgroup key={g.id} label={g.labelCn}>{WORKSTATION_FIELDS.filter(f=>f.group===g.id).map(f=><option key={f.id} value={f.id}>{f.labelCn}</option>)}</optgroup>)}
    </select></label>
    <label className="block">云量 <select aria-label="工作台云量" className="w-full bg-slate-900 p-1" value={['clouds','low_clouds','mid_clouds','high_clouds'].includes(value.field)?value.field:'none'} onChange={e=>onChange({...value,field:e.target.value as BaseWeatherOptions['field']})}><option value="none">关闭/其他要素</option>{WORKSTATION_FIELDS.filter(field=>['clouds','low_clouds','mid_clouds','high_clouds'].includes(field.id)).map(field=><option key={field.id} value={field.id}>{field.labelCn}</option>)}</select></label>
    <label className="block">输出网格 <select aria-label="工作台分辨率" className="w-full bg-slate-900 p-1" value={value.step} onChange={e=>onChange({...value,step:e.target.value as BaseWeatherOptions['step']})}>{CLOUD_STEPS.map(s=><option key={s} value={s}>{s}°</option>)}</select></label>
    <label className="block">雷达监测 <select aria-label="工作台雷达监测" className="w-full bg-slate-900 p-1" value={value.radar} onChange={e=>onChange({...value,radar:e.target.value as BaseWeatherOptions['radar']})}><option value="off">关闭</option><option value="rainviewer">回波拼图</option><option value="reflectivity">NEXRAD 基础反射率</option><option value="velocity">NEXRAD 径向速度</option></select></label>
    {['reflectivity','velocity'].includes(value.radar)&&<label className="block">雷达站 <select aria-label="工作台雷达站" className="w-full bg-slate-900 p-1" value={value.site} onChange={e=>onChange({...value,site:e.target.value as BaseWeatherOptions['site']})}>{Object.entries(RADAR_SITES).map(([id,name])=><option key={id} value={id}>{id} {name}</option>)}</select></label>}
    <p className="text-[10px] text-slate-400">全部74项在下方八组图层中独立开关、叠加、调透明度及排序。基础选择用于快速添加；取消请关闭相应图层。云量是百分比，云底为机场点实测；0.10°为插值输出，不是原生精度。未接资料的图层显式缺测。雷达数值仅覆盖已接美国站点。</p>
  </section>;
}
