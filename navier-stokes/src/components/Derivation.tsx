import { useEffect, useRef } from 'react';
import { SECTIONS, SYMBOLS } from '../content';
import { Tex } from './Tex';

export function Derivation({ section, onClose }: { section: string | null; onClose: () => void }) {
  const open = section !== null;
  const ref = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) {
      d.showModal();
      const el = body.current?.querySelector(`#s-${section}`);
      if (el && section !== SECTIONS[0].id) el.scrollIntoView({ block: 'start' });
      else body.current?.scrollTo(0, 0);
    }
    if (!open && d.open) d.close();
  }, [open, section]);

  const go = (id: string) =>
    body.current?.querySelector(`#s-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="sheet-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      {open && (
        <div className="sheet-inner">
          <header>
            <h2 id="sheet-title" className="font-display text-2xl">
              完整推导
            </h2>
            <button type="button" className="btn" onClick={onClose}>
              关闭
            </button>
          </header>
          <div className="sheet-cols">
            <nav aria-label="章节">
              <ol>
                {SECTIONS.map((s) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => go(s.id)}>
                      {s.title}
                    </button>
                  </li>
                ))}
                <li>
                  <button type="button" onClick={() => go('symbols')}>
                    符号表
                  </button>
                </li>
              </ol>
            </nav>
            <div className="sheet-body" ref={body} tabIndex={0}>
              {SECTIONS.map((s) => (
                <section key={s.id} id={`s-${s.id}`}>
                  <h3 className="font-display">{s.title}</h3>
                  {s.blocks.map((b, k) =>
                    b.m ? (
                      <div key={k} className="math">
                        <Tex tex={b.m} display />
                      </div>
                    ) : b.links ? (
                      <ul key={k} className="links">
                        {b.links.map(([name, url]) => (
                          <li key={url}>
                            <a href={url} target="_blank" rel="noreferrer">
                              {name}
                            </a>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p key={k}>{b.t}</p>
                    ),
                  )}
                </section>
              ))}
              <section id="s-symbols">
                <h3 className="font-display">符号表</h3>
                <table className="symbols">
                  <tbody>
                    {SYMBOLS.map(([m, n, u]) => (
                      <tr key={m}>
                        <td>
                          <Tex tex={m} />
                        </td>
                        <td>{n}</td>
                        <td>{u}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
