# -*- coding: utf-8 -*-
"""icons 操作栏补齐：sy 11~17（洞察/罗盘/商店/存档/读档/设置/物品）。
原整图集 icons.png 有 18 行，此前单体化只覆盖 dat 表里的 11 行，
OperationBar 引用的 sy 11~17 抽帧为空白。本文件按原像素稿逻辑矢量重绘。
32x32 单帧，风格与 gen_icons.py 一致（描边+渐变+高光）。"""
import os
import sys
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_lib import OUTLINE, tile, shade, lg, rg, ell, rect, path, hl

ROOT = r"D:\remark\jsx-game-canvas\public\Sprite\icons"

# icons.dat 追加顺序 = sy 行序
NEW_IDS = ["inspect", "compass", "shop", "save", "load", "settings", "items"]


def gen_inspect():
    """洞察（怪物图鉴）：竖剑+翼状护手徽章，红宝石居中。"""
    def draw(g):
        defs = lg(g + "b", "#eef2f8", "#9ab0c8") + lg(g + "w", "#b8a4e8", "#7a5ac8")
        b = []
        # 两侧翼状护手
        b.append(path("M15 15.2 Q8 11.6 3.6 13.2 Q7.4 15.6 6.8 19.4 Q11.6 18.6 14.8 20.4 Z",
                      f"url(#{g}w)", sw=1.0))
        b.append(path("M17 15.2 Q24 11.6 28.4 13.2 Q24.6 15.6 25.2 19.4 Q20.4 18.6 17.2 20.4 Z",
                      f"url(#{g}w)", sw=1.0))
        # 中央竖剑（尖端朝下）
        b.append(path("M16 3.4 L18.4 6.6 L17.4 24.4 L14.6 24.4 L13.6 6.6 Z", f"url(#{g}b)", sw=1.0))
        b.append(path("M16 4.4 L16 24", "none", stroke="#ffffff", sw=0.8, opacity=0.7,
                      extra='stroke-linecap="round"'))
        # 剑柄
        b.append(rect(14.6, 24.4, 2.8, 4.4, "#7a5a30", sw=0.8, rx=0.9))
        b.append(f'<circle cx="16" cy="29.6" r="1.4" fill="#c8a45a" stroke="{OUTLINE}" stroke-width="0.7"/>')
        # 红宝石
        b.append(f'<circle cx="16" cy="13.4" r="2.4" fill="#e03040" stroke="{OUTLINE}" stroke-width="0.8"/>')
        b.append(ell(15.2, 12.6, 0.8, 0.5, "#ff9a9a", stroke="none", opacity=0.85))
        return defs, "".join(b)
    return draw


def gen_compass():
    """罗盘：八方罗盘雪花，四长轴+四短斜轴，深色菱形芯。
    尖刺几何：方向向量 (dx,dy)，垂直向量 (dy,-dx)，
    菱形 = 底部两点(±w) + 轴尖(R)。"""
    def draw(g):
        defs = lg(g + "s", "#ffffff", "#98a8bc")
        b = []
        cxy = 16

        def spike(dx, dy, base, half_w, reach, sw=0.9, op=None):
            px, py = dy, -dx  # 垂直方向
            bx = cxy + dx * base
            by = cxy + dy * base
            d = (f"M{bx + px * half_w:.2f} {by + py * half_w:.2f} "
                 f"L{cxy + dx * reach:.2f} {cxy + dy * reach:.2f} "
                 f"L{bx - px * half_w:.2f} {by - py * half_w:.2f} Z")
            return path(d, f"url(#{g}s)", sw=sw, opacity=op)

        # 四条长轴（N/E/S/W）
        for dx, dy in ((0, -1), (1, 0), (0, 1), (-1, 0)):
            b.append(spike(dx, dy, base=2.4, half_w=3.4, reach=12.6))
        # 四条短斜轴
        for dx, dy in ((0.707, -0.707), (0.707, 0.707), (-0.707, 0.707), (-0.707, -0.707)):
            b.append(spike(dx, dy, base=2, half_w=2.6, reach=9.4, sw=0.7, op=0.95))
        # 中心菱形芯 + 白点
        b.append(path(f"M{cxy} {cxy - 2.2} L{cxy + 2.2} {cxy} L{cxy} {cxy + 2.2} L{cxy - 2.2} {cxy} Z",
                      "#2a3448", sw=0.9))
        b.append(f'<circle cx="{cxy}" cy="{cxy}" r="1.1" fill="#ffffff" stroke="none"/>')
        return defs, "".join(b)
    return draw


def gen_shop():
    """商店：红白条纹雨棚店面，蓝窗蓝门。"""
    def draw(g):
        defs = lg(g + "w", "#f6e8c8", "#d8bc8a") + lg(g + "r", "#e85a4a", "#b03028")
        b = []
        # 店体
        b.append(rect(6, 13.6, 20, 14, f"url(#{g}w)", sw=1.0))
        # 雨棚：白底红条纹，底缘扇贝弧
        stripes = []
        for i in range(6):
            x = 4 + i * 4
            col = "#ffffff" if i % 2 == 0 else f"url(#{g}r)"
            stripes.append(f'<path d="M{x} 9.4 L{x + 4} 9.4 L{x + 4} 14.8 Q{x + 2} 16.4 {x} 14.8 Z" fill="{col}" stroke="{OUTLINE}" stroke-width="0.7"/>')
        b.append("".join(stripes))
        b.append(rect(4, 9.4, 24, 2.2, f"url(#{g}r)", sw=0.8))
        # 门与窗
        b.append(rect(13.6, 19, 5, 8.6, "#4a8ac0", sw=0.9, rx=0.6))
        b.append(f'<circle cx="17.4" cy="23.4" r="0.7" fill="#ffd24a" stroke="{OUTLINE}" stroke-width="0.5"/>')
        b.append(rect(8.4, 18.6, 3.6, 3.6, "#7ac0f0", sw=0.8, rx=0.5))
        b.append(rect(20, 18.6, 3.6, 3.6, "#7ac0f0", sw=0.8, rx=0.5))
        return defs, "".join(b)
    return draw


def _circle_folder(circle_lg, folder_y_arrow=False):
    """共用底座：渐变圆 + 白色文件夹（save 版本带下箭头，load 版本开口托盘）。"""
    def draw(g):
        defs = circle_lg(g)
        b = []
        c = ("#e83a8a", "#a02060") if folder_y_arrow else ("#ffb020", "#c87010")
        b.append(f'<circle cx="16" cy="16" r="11.8" fill="url(#{g}c)" stroke="{shade(c[1], -0.3)}" stroke-width="1.2"/>')
        b.append(f'<circle cx="16" cy="16" r="9" fill="none" stroke="#fff" stroke-width="1" opacity="0.45"/>')
        if folder_y_arrow:
            # 存档：文件夹 + 下箭头
            b.append(path("M9.6 12.6 L13.4 12.6 L15 14.4 L22.4 14.4 L22.4 21.8 L9.6 21.8 Z",
                          "#ffffff", sw=0.9))
            b.append(path("M16 15.2 L16 19.6 M13.8 17.6 L16 19.8 L18.2 17.6",
                          "none", stroke="#e83a8a", sw=1.4, extra='stroke-linecap="round" stroke-linejoin="round"'))
        else:
            # 读档：开口托盘文件夹
            b.append(path("M9.6 12.2 L13.6 12.2 L15.2 14 L22.4 14 L22.4 15.8 L10.8 15.8 Z",
                          "#ffffff", sw=0.9))
            b.append(rect(9.6, 17.4, 12.8, 4.6, "#ffffff", sw=0.9, rx=0.7))
            b.append(f'<path d="M11.6 19.7 L20.4 19.7" stroke="#ffb020" stroke-width="1.1" stroke-linecap="round"/>')
        return defs, "".join(b)
    return draw


gen_save = _circle_folder(lambda g: lg(g + "c", "#ff6ab0", "#c02070"), folder_y_arrow=True)
gen_load = _circle_folder(lambda g: lg(g + "c", "#ffd050", "#e89010"), folder_y_arrow=False)


def gen_settings():
    """设置：紫色圆底 + 白色九宫格。"""
    def draw(g):
        defs = lg(g + "c", "#b070d8", "#7030a8")
        b = []
        b.append(f'<circle cx="16" cy="16" r="11.8" fill="url(#{g}c)" stroke="{shade("#7030a8", -0.3)}" stroke-width="1.2"/>')
        b.append(f'<circle cx="16" cy="16" r="9" fill="none" stroke="#fff" stroke-width="1" opacity="0.45"/>')
        for r in range(3):
            for col in range(3):
                x = 10.6 + col * 3.9
                y = 10.6 + r * 3.9
                b.append(rect(x, y, 2.6, 2.6, "#ffffff", stroke="none", rx=0.6))
        return defs, "".join(b)
    return draw


def gen_items():
    """物品：淡紫圆角方底 + 交叉的剑与杖。"""
    def draw(g):
        defs = lg(g + "b", "#dfe4f6", "#b0b8d8") + lg(g + "s", "#eef2f8", "#9ab0c8")
        b = []
        b.append(rect(3.4, 3.4, 25.2, 25.2, f"url(#{g}b)", sw=1.1, rx=5))
        # 杖（棕红弯钩，左下-右上）
        b.append(path("M7.6 25.4 Q13 20.4 19.6 13.6 Q22.6 10.6 21.4 8.2 Q20.4 6.6 18.4 7.4",
                      "none", stroke="#a05a2a", sw=2.6, extra='stroke-linecap="round"'))
        b.append(path("M7.6 25.4 Q13 20.4 19.6 13.6 Q22.6 10.6 21.4 8.2 Q20.4 6.6 18.4 7.4",
                      "none", stroke="#d88a4a", sw=1.1, extra='stroke-linecap="round"'))
        # 剑（银白，右上-左下）
        b.append(path("M23.4 6.2 L26 8.8 L13.2 22.6 L9.4 24.6 L11.2 20.8 Z", f"url(#{g}s)", sw=1.0))
        b.append(f'<path d="M24.2 7.4 L12.4 20.4" stroke="#ffffff" stroke-width="0.8" opacity="0.7" stroke-linecap="round"/>')
        # 剑柄挡片
        b.append(rect(9.8, 20.2, 4.4, 1.8, "#c8a45a", sw=0.8, rx=0.8,
                      extra='transform="rotate(45 12 21.1)"'))
        return defs, "".join(b)
    return draw


GENS = {
    "inspect": gen_inspect(),
    "compass": gen_compass(),
    "shop": gen_shop(),
    "save": gen_save,
    "load": gen_load,
    "settings": gen_settings(),
    "items": gen_items(),
}

if __name__ == "__main__":
    assert set(GENS) == set(NEW_IDS), "GENS 与 NEW_IDS 不一致"
    for sid, fn in GENS.items():
        svg = tile(fn)
        ET.fromstring(svg)  # 生成即校验 XML 良构
        fp = os.path.join(ROOT, sid + ".svg")
        with open(fp, "w", encoding="utf-8", newline="\n") as f:
            f.write(svg)
        print("wrote", sid)
    # 追加到 icons.dat（若尚未存在）
    dat_fp = os.path.join(os.path.dirname(ROOT), "icons.dat")
    with open(dat_fp, encoding="utf-8") as f:
        lines = [l.strip() for l in f.read().splitlines()]
    missing = [i for i in NEW_IDS if i not in lines]
    if missing:
        with open(dat_fp, "a", encoding="utf-8", newline="\n") as f:
            f.write("\n" + "\n".join(missing) + "\n")
        print("dat appended:", missing)
    else:
        print("dat already up to date")
