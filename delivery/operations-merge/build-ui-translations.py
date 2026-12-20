"""Build offline UI translations from static labels, not runtime/user data.
Google public machine translation is used only during this development step.
Outputs must be treated as machine-translated UI, not professionally reviewed meteorological translations.
"""
import concurrent.futures, json, pathlib, time, urllib.parse, urllib.request
root=pathlib.Path(__file__).resolve().parents[2]
spec=json.loads((root/'delivery/operations-merge/ui-labels.json').read_text(encoding='utf-8'))
labels=spec['labels']
output={lang:{} for lang in ['zh','en','ja','ko','fr','de','es','ru']}

def translate(lang, batch):
    text='\n'.join(batch)
    url='https://translate.googleapis.com/translate_a/single?'+urllib.parse.urlencode({'client':'gtx','sl':'auto','tl':lang,'dt':'t','q':text})
    for attempt in range(3):
        try:
            response=json.load(urllib.request.urlopen(url,timeout=25))
            lines=''.join(segment[0] for segment in response[0] if segment[0]).splitlines()
            if len(lines)==len(batch): return lang,dict(zip(batch,lines))
        except Exception:
            time.sleep(attempt+1)
    return lang,{}

jobs=[]
for lang in output:
    needed=[]
    for label in labels:
        if (lang=='zh' and any('\u4e00'<=c<='\u9fff' for c in label)) or (lang=='en' and not any('\u4e00'<=c<='\u9fff' for c in label)):
            output[lang][label]=label
        else:needed.append(label)
    for start in range(0,len(needed),22):jobs.append((lang,needed[start:start+22]))
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
    futures=[pool.submit(translate,*job) for job in jobs]
    for index,future in enumerate(concurrent.futures.as_completed(futures)):
        lang,data=future.result();output[lang].update(data)
        if index%20==0:print('batches',index,'/',len(jobs),flush=True)
for lang in output:
    for original,english in spec['aliases'].items():
        if english in output[lang]:output[lang][original]=output[lang][english]
(root/'src/modules/operations/business-ui-translations.json').write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(root/'delivery/operations-merge/translation-coverage.json').write_text(json.dumps({'type':'offline machine-translated static UI; reports/data not translated','labels':len(labels),'counts':{lang:len(data) for lang,data in output.items()}},indent=2)+'\n',encoding='utf-8')
print('done', {lang:len(data) for lang,data in output.items()},flush=True)
