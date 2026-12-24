import re,json,collections
P='/home/user/kiteline/research/prototypes/review/session-traps.py'
S='/tmp/claude-0/s/719184418406/scratchpad/review/repos/'
src=open(P.replace('session-traps','session-rounds')).read()
import sys; sys.argv=['x',S+'ec-index.json',S+'entire-cp','/dev/null']
ns={'__name__':'x','__file__':P}; exec(src[:src.index('rows = []')],ns)
human,cat,best=ns['human'],ns['cat'],ns['best']
ADD=re.compile(r'\bgit\b[^\n;|&]*\b(add|commit|stash(?! list| show)|reset|rebase|checkout|switch|restore|rm|mv|merge|cherry-pick)\b'); COMMIT=re.compile(r'\bgit\b[^\n;|&]*\bcommit\b'); STAGE=re.compile(r'\bgit\b[^\n;|&]*\badd\b')
c=collections.Counter(); sess=collections.defaultdict(set)
for sid,(size,sha) in best.items():
    cur=None; turns=[]
    for line in cat(sha).decode('utf8','replace').splitlines():
        try:d=json.loads(line)
        except Exception:continue
        if 'message' not in d: continue
        if human(d): cur={'edit':0,'x':set()}; turns.append(cur)
        if cur is None: continue
        m=d['message'].get('content')
        if d.get('type')=='assistant' and isinstance(m,list):
            for q in m:
                if q.get('type')!='tool_use': continue
                if q['name'] in('Edit','Write','MultiEdit'): cur['edit']=1
                if q['name']=='Bash':
                    s=str(q.get('input',{}).get('command',''))
                    if ADD.search(s): cur['x'].add('index')
                    if STAGE.search(s): cur['x'].add('stage')
                    if COMMIT.search(s): cur['x'].add('commit')
    e=[t for t in turns if t['edit']]
    if e:
        c['sess']+=1; c['edit']+=len(e)
        for k in('index','stage','commit'): c[k]+=sum(k in t['x'] for t in e); c['s_'+k]+=any(k in t['x'] for t in turns)
print(dict(c)); 
for k in('index','stage','commit'): print(k,f"edit turns {c[k]/c['edit']:.0%} sessions {c['s_'+k]/c['sess']:.0%}")
