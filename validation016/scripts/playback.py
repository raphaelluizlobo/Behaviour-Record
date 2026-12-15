from pathlib import Path
from boris import mpv2, project_functions

path=Path('validation016/raw/Behaviour-Record.boris').resolve()
_,_,project,_=project_functions.open_project_json(str(path))
player=mpv2.MPV(vo='null',ao='null',config=False,speed=4)
try:
    for label,obs in project['observations'].items():
        file=Path(obs['file']['1'][0]).resolve()
        player.play(str(file))
        player.wait_until_playing(timeout=5)
        player.wait_for_property('time-pos',lambda t:t is not None and t>=0.5,timeout=5)
        player.wait_for_playback(timeout=5)
        print(label,'reached 0.5 s and ended')
finally:
    player.terminate()
