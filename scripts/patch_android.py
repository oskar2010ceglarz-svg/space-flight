#!/usr/bin/env python3
"""Dostosowuje świeżo wygenerowany projekt Capacitor (android/) do gry:
pion, pełny ekran, ikona, ekran startowy. Uruchamiane w CI po `npx cap add android`."""
import glob
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AND = os.path.join(ROOT, 'android', 'app', 'src', 'main')
ASSETS = os.path.join(ROOT, 'assets', 'android')


def read(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


def write(p, s):
    with open(p, 'w', encoding='utf-8') as f:
        f.write(s)


# 1) manifest: pion
mf = os.path.join(AND, 'AndroidManifest.xml')
s = read(mf)
if 'android:screenOrientation' not in s:
    s, n = re.subn(r'(<activity\b)', r'\1\n            android:screenOrientation="portrait"', s, count=1)
    if n != 1:
        sys.exit('Nie znaleziono <activity> w AndroidManifest.xml')
write(mf, s)

# 2) MainActivity: pełny ekran, ekran nie gaśnie, wcięcie kamery
mains = glob.glob(os.path.join(AND, 'java', '**', 'MainActivity.java'), recursive=True)
if len(mains) != 1:
    sys.exit('Nie znaleziono MainActivity.java')
pkg = re.search(r'^package\s+([\w.]+);', read(mains[0]), re.M).group(1)
write(mains[0], f'''package {pkg};

import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {{
    @Override
    public void onCreate(Bundle savedInstanceState) {{
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {{
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }}
        hideSystemBars();
    }}

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {{
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }}

    private void hideSystemBars() {{
        Window w = getWindow();
        WindowCompat.setDecorFitsSystemWindows(w, false);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }}
}}
''')

# 3) ikony
DENS = {'mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'}
count = 0
for d in glob.glob(os.path.join(AND, 'res', 'mipmap-*')):
    dens = os.path.basename(d).split('-', 1)[1]
    if dens not in DENS:
        continue
    for name in ('ic_launcher', 'ic_launcher_round', 'ic_launcher_foreground'):
        dst = os.path.join(d, name + '.png')
        src = os.path.join(ASSETS, f'{name}-{dens}.png')
        if os.path.exists(dst) and os.path.exists(src):
            shutil.copyfile(src, dst)
            count += 1
print('ikony podmienione:', count)
write(os.path.join(AND, 'res', 'values', 'ic_launcher_background.xml'),
      '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0B0F1D</color>\n</resources>\n')

# 4) ekran startowy
n = 0
for p in glob.glob(os.path.join(AND, 'res', 'drawable*', 'splash.png')):
    shutil.copyfile(os.path.join(ASSETS, 'splash.png'), p)
    n += 1
print('splash podmieniony:', n)

# 5) motyw startowy Androida 12+: ciemne tło i nasza ikona
st = os.path.join(AND, 'res', 'values', 'styles.xml')
s = read(st)
if 'windowSplashScreenBackground' not in s:
    s = s.replace('<item name="android:background">@drawable/splash</item>',
                  '<item name="android:background">@drawable/splash</item>\n'
                  '        <item name="windowSplashScreenBackground">#0B0F1D</item>\n'
                  '        <item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>')
write(st, s)
print('gotowe')
