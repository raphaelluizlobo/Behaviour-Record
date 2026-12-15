import ctypes
import os
import shutil
import subprocess
import sys
import tempfile
from ctypes import wintypes
from pathlib import Path


FORMATS = {
    'mp4': ('libx264', 'aac'), 'mov': ('libx264', 'aac'), 'mkv': ('libx264', 'aac'),
    'avi': ('mpeg4', 'libmp3lame'), 'wmv': ('wmv2', 'wmav2'), 'webm': ('libvpx-vp9', 'libopus'),
}
LIMITS = {'brightness': (50, 150, 100), 'contrast': (50, 150, 100),
          'gain': (0, 12, 0), 'saturation': (0, 200, 100), 'sharpness': (0, 5, 0),
          'zoom': (100, 400, 100), **{edge: (0, 90, 0) for edge in ('left', 'right', 'top', 'bottom')}}
DEFAULTS = {**{key: limit[2] for key, limit in LIMITS.items()}, 'sound': False, 'format': 'auto'}


def ffmpeg_path():
    app_dir = Path(sys.executable).parent if getattr(sys, 'frozen', False) else Path(__file__).parent
    for local in (app_dir / 'ffmpeg.exe', app_dir / 'ffmpeg/bin/ffmpeg.exe'):
        if local.is_file():
            return str(local)
    executable = shutil.which('ffmpeg')
    if executable:
        return executable
    packages = Path(os.environ.get('LOCALAPPDATA', '')) / 'Microsoft/WinGet/Packages'
    return next((str(p) for p in packages.glob('Gyan.FFmpeg_*/ffmpeg-*/bin/ffmpeg.exe') if p.is_file()), None)


def configure(old, patch):
    result = {**DEFAULTS, **old}
    for key, value in patch.items():
        if key in LIMITS and type(value) is int and LIMITS[key][0] <= value <= LIMITS[key][1]:
            result[key] = value
        elif key == 'sound' and isinstance(value, bool):
            result[key] = value
        elif key == 'format' and value in ('auto', *FORMATS):
            result[key] = value
        elif key == 'mode' and value in ('auto', '24', '30', '60', '720p30'):
            result[key] = value
        else:
            raise ValueError('invalidCapture')
    if result['left'] + result['right'] > 95 or result['top'] + result['bottom'] > 95:
        raise ValueError('invalidCapture')
    if (result['format'] != 'auto' or result['sharpness']) and not ffmpeg_path():
        raise ValueError('needEncoder')
    return result


def native_filters(settings):
    # FFmpeg autorotates mobile footage before applying these filters.
    width = (100 - settings['left'] - settings['right']) / 100
    height = (100 - settings['top'] - settings['bottom']) / 100
    zoom = settings['zoom'] / 100
    gain = settings['brightness'] / 100 * 10 ** (settings['gain'] / 20)
    return [
        f"crop=w='max(2,trunc(iw*{width}/2)*2)':h='max(2,trunc(ih*{height}/2)*2)':"
        f"x=iw*{settings['left']}/100:y=ih*{settings['top']}/100",
        f"crop=w='max(2,trunc(iw/{zoom}/2)*2)':h='max(2,trunc(ih/{zoom}/2)*2)'",
        f"scale=w='max(2,round(iw*{zoom}/2)*2)':h='max(2,round(ih*{zoom}/2)*2)'",
        f"lutyuv=y='clip((val-16)*{gain}+16,0,255)'",
        f"eq=contrast={settings['contrast']/100}:saturation={settings['saturation']/100}",
    ]


def convert(source, destination, fmt, settings, native_labels=None):
    encoder = ffmpeg_path()
    if not encoder:
        raise ValueError('needEncoder')
    video, audio = FORMATS[fmt]
    native = native_labels is not None
    filters = native_filters(settings) if native else ['pad=ceil(iw/2)*2:ceil(ih/2)*2']
    if settings['sharpness']:
        filters.append('unsharp=5:5:' + str(settings['sharpness'] * 0.3))
    if native_labels:
        fonts = Path(os.environ.get('WINDIR', 'C:/Windows'), 'Fonts')
        indic_text = any('\u0900' <= ch <= '\u09ff' for line in native_labels for ch in line)
        face = 'Nirmala.ttf' if indic_text and (fonts / 'Nirmala.ttf').is_file() else 'segoeui.ttf'
        font = (fonts / face).as_posix().replace(':', r'\:')
        font_option = f"fontfile='{font}'" if os.name == 'nt' else "font=sans"
        filters.append(f"drawtext={font_option}:textfile=labels.txt:expansion=none:"
                       "fontsize='max(14,min(w,h)*0.029)':fontcolor=white:box=1:boxcolor=black@0.72:"
                       "boxborderw=5:x=max(5\\,w-tw-10):y=max(5\\,h-th-10)")
    cmd = [encoder, '-nostdin', '-hide_banner', '-loglevel', 'error', '-y']
    if native:
        cmd += ['-protocol_whitelist', 'file,pipe', '-format_whitelist', 'mov,matroska,webm', '-progress', 'pipe:1']
    cmd += ['-i', str(source.resolve()), '-map', '0:v:0', '-vf', ','.join(filters), '-c:v', video, '-pix_fmt', 'yuv420p']
    if settings['sound']:
        cmd += ['-map', '0:a:0', '-c:a', audio, '-ar', '48000']
    else:
        cmd.append('-an')
    if video == 'libx264':
        cmd += ['-preset', 'veryfast', '-crf', '18']
    elif video == 'libvpx-vp9':
        cmd += ['-deadline', 'realtime', '-cpu-used', '6', '-b:v', '0', '-crf', '28']
    else:
        cmd += ['-b:v', '6M']
    cmd += [str(destination.resolve())]
    with tempfile.TemporaryDirectory() as scratch:
        if native_labels:
            (Path(scratch) / 'labels.txt').write_text('\n'.join(native_labels), encoding='utf-8')
        run = subprocess.run(cmd, cwd=scratch, stdin=subprocess.DEVNULL, capture_output=True,
                             creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    if run.returncode:
        raise ValueError('conversionFailed')
    if native:
        stamps = [value for line in run.stdout.splitlines() if line.startswith(b'out_time_us=')
                  and (value := line.partition(b'=')[2]).isdigit()]
        if not stamps or int(stamps[-1]) <= 0:
            raise ValueError('conversionFailed')
        return int(stamps[-1]) / 1_000_000


def choose_folder():
    if sys.platform == 'darwin':
        script = ('try\nreturn POSIX path of (choose folder with prompt "Choose a video folder")'
                  '\non error number -128\nreturn ""\nend try')
        result = subprocess.run(['/usr/bin/osascript', '-e', script], check=True,
                                capture_output=True, text=True)
        selected = result.stdout.removesuffix('\n')
        return Path(selected) if selected else None
    if os.name != 'nt':
        result = subprocess.run(['zenity', '--file-selection', '--directory', '--title=Behaviour Record'],
                                capture_output=True, text=True)
        if result.returncode == 1:
            return None
        result.check_returncode()
        return Path(result.stdout.rstrip('\n'))
    class BrowseInfo(ctypes.Structure):
        _fields_ = [('hwndOwner', wintypes.HWND), ('pidlRoot', ctypes.c_void_p),
                    ('displayName', wintypes.LPWSTR), ('title', wintypes.LPCWSTR),
                    ('flags', wintypes.UINT), ('callback', ctypes.c_void_p),
                    ('param', wintypes.LPARAM), ('image', ctypes.c_int)]
    shell, ole = ctypes.windll.shell32, ctypes.windll.ole32
    ole.CoInitialize(None)
    try:
        info = BrowseInfo()
        display = ctypes.create_unicode_buffer(260)
        info.displayName = ctypes.cast(display, wintypes.LPWSTR)
        info.title = 'Behaviour Record'
        info.flags = 0x0041
        ctypes.windll.user32.GetForegroundWindow.restype = wintypes.HWND
        info.hwndOwner = ctypes.windll.user32.GetForegroundWindow()
        shell.SHBrowseForFolderW.restype = ctypes.c_void_p
        pidl = shell.SHBrowseForFolderW(ctypes.byref(info))
        if not pidl:
            return None
        try:
            path = ctypes.create_unicode_buffer(32768)
            if shell.SHGetPathFromIDListW(ctypes.c_void_p(pidl), path):
                return Path(path.value)
            raise ValueError('fileError')
        finally:
            ole.CoTaskMemFree(ctypes.c_void_p(pidl))
    finally:
        ole.CoUninitialize()
