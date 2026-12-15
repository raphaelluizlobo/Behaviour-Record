import json
from pathlib import Path
from boris import project_functions

path=Path('validation016/raw/Behaviour-Record.boris').resolve()
_,changed,project,message=project_functions.open_project_json(str(path))
records=json.loads(Path('validation016/fixtures/reference.json').read_bytes())['OF']['records']
assert len(project['observations'])==len(records)==20
for i,r in enumerate(records,1):
    obs=project['observations'][f'Trial {i:05}']
    file=Path(obs['file']['1'][0])
    assert file.is_file() and file.resolve()==(Path(r['folder'])/r['current']).resolve()
    assert obs['independent_variables']==dict(zip(['Animal ID','Analysis','Stage','Day','Trial'],
        [r[k] for k in ('id','analise','stage','dia','trial')]))
print('PASS: 20 observations, 100 variable values, 20 paths. Project changed:',changed)
