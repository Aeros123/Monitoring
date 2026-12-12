"""
Generator Blueprint PCB (AutoCAD DXF R12 + Preview SVG)
-------------------------------------------------------
Proyek : AquaSense — Sistem Monitoring Kualitas Air Kolam Ikan
Board  : Wemos D1 Mini + ADS1115 + pH-4502C + TDS SEN0244 +
         Turbidity AB147 + XKC-Y25-NPN + DS18B20 + 6 Resistor
Ukuran : 90.0 mm x 70.0 mm (Pitch standar 2.54 mm)
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from pathlib import Path

BOARD_W = 90.0
BOARD_H = 70.0
PITCH = 2.54


@dataclass
class Pad:
    x: float
    y: float
    net: str
    pad_dia: float = 1.80
    drill_dia: float = 1.00
    label: str = ""
    square: bool = False


@dataclass
class Trace:
    net: str
    layer: str  # "TRACE_BOTTOM" or "TRACE_TOP"
    points: list[tuple[float, float]]
    width: float = 0.60


@dataclass
class CadDesign:
    pads: list[Pad] = field(default_factory=list)
    traces: list[Trace] = field(default_factory=list)
    outlines: list[tuple[str, float, float, float, float]] = field(default_factory=list)
    circles: list[tuple[str, float, float, float]] = field(default_factory=list)
    texts: list[tuple[str, float, float, float, str, float]] = field(default_factory=list)

    def add_rect(self, layer: str, x: float, y: float, w: float, h: float) -> None:
        self.outlines.extend(
            [
                (layer, x, y, x + w, y),
                (layer, x + w, y, x + w, y + h),
                (layer, x + w, y + h, x, y + h),
                (layer, x, y + h, x, y),
            ]
        )

    def add_line(self, layer: str, x1: float, y1: float, x2: float, y2: float) -> None:
        self.outlines.append((layer, x1, y1, x2, y2))

    def add_circle(self, layer: str, cx: float, cy: float, r: float) -> None:
        self.circles.append((layer, cx, cy, r))

    def add_text(self, layer: str, x: float, y: float, h: float, text: str, rot: float = 0.0) -> None:
        self.texts.append((layer, x, y, h, text, rot))


def build_design() -> CadDesign:
    d = CadDesign()

    # 1. Board Outline & 4x Mounting Holes M3 (Ø 3.2 mm)
    d.add_rect("BOARD_OUTLINE", 0.0, 0.0, BOARD_W, BOARD_H)
    for mx, my in [(4.0, 4.0), (BOARD_W - 4.0, 4.0), (4.0, BOARD_H - 4.0), (BOARD_W - 4.0, BOARD_H - 4.0)]:
        d.add_circle("DRILL_HOLES", mx, my, 1.6)  # Ø3.2 mm
        d.add_circle("SILKSCREEN", mx, my, 3.0)   # Keepout Ø6.0 mm

    d.add_text("SILKSCREEN", 10.0, 1.8, 1.6, "AQUASENSE KOLAM IKAN PCB REV 1.0 (90x70mm)")

    # 2. U1: WEMOS D1 MINI (Vertical, USB menghadap bawah Y=12)
    # Center X=24.0 -> Left X=12.57, Right X=35.43 (jarak 22.86 mm = 9 * 2.54 mm)
    wemos_cx = 24.0
    wemos_lx = wemos_cx - 11.43
    wemos_rx = wemos_cx + 11.43
    wemos_y0 = 18.0

    left_pins = [
        ("3V3", "3V3"),
        ("D8", "NC_D8"),
        ("D7", "XKC_OUT"),
        ("D6", "DS_DATA"),
        ("D5", "TDS_VCC"),
        ("D0", "NC_D0"),
        ("A0", "NC_A0"),
        ("RST", "NC_RST"),
    ]
    right_pins = [
        ("5V", "5V"),
        ("G", "GND"),
        ("D4", "NC_D4"),
        ("D3", "NC_D3"),
        ("D2", "I2C_SDA"),
        ("D1", "I2C_SCL"),
        ("RX", "NC_RX"),
        ("TX", "NC_TX"),
    ]

    d.add_rect("SILKSCREEN", wemos_cx - 12.8, wemos_y0 - 2.5, 25.6, 34.2)
    d.add_rect("SILKSCREEN", wemos_cx - 4.0, wemos_y0 - 3.8, 8.0, 2.5)
    d.add_text("SILKSCREEN", wemos_cx - 2.2, wemos_y0 - 6.0, 1.2, "USB")
    d.add_text("SILKSCREEN", wemos_cx - 8.5, wemos_y0 + 21.5, 1.5, "U1 WEMOS D1 MINI")

    wemos_pos: dict[str, tuple[float, float]] = {}
    for idx, (label, net) in enumerate(left_pins):
        py = wemos_y0 + idx * PITCH
        d.pads.append(Pad(wemos_lx, py, net, pad_dia=1.75, drill_dia=1.0, label=label, square=(idx == 0)))
        d.add_text("SILKSCREEN", wemos_lx + 1.4, py - 0.45, 1.0, label)
        wemos_pos[label] = (wemos_lx, py)

    for idx, (label, net) in enumerate(right_pins):
        py = wemos_y0 + idx * PITCH
        d.pads.append(Pad(wemos_rx, py, net, pad_dia=1.75, drill_dia=1.0, label=label, square=(idx == 0)))
        d.add_text("SILKSCREEN", wemos_rx - 4.0, py - 0.45, 1.0, label)
        wemos_pos[label] = (wemos_rx, py)

    # 3. U2: ADS1115 (10-pin header vertikal di X=48.0, Y=58.0 turun ke 35.14)
    ads_x = 48.0
    ads_y_top = 58.0
    ads_pins = [
        ("VDD", "3V3"),
        ("GND", "GND"),
        ("SCL", "I2C_SCL"),
        ("SDA", "I2C_SDA"),
        ("ADDR", "GND"),
        ("ALRT", "NC_ALRT"),
        ("A0", "ADS_A0"),
        ("A1", "TDS_SIG"),
        ("A2", "ADS_A2"),
        ("A3", "NC_A3"),
    ]
    d.add_rect("SILKSCREEN", ads_x - 1.8, ads_y_top - 9 * PITCH - 2.0, 10.5, 9 * PITCH + 4.0)
    d.add_text("SILKSCREEN", ads_x + 2.5, ads_y_top - 2.0, 1.3, "U2 ADS1115")

    ads_pos: dict[str, tuple[float, float]] = {}
    for idx, (label, net) in enumerate(ads_pins):
        py = ads_y_top - idx * PITCH
        d.pads.append(Pad(ads_x, py, net, pad_dia=1.75, drill_dia=1.0, label=label, square=(idx == 0)))
        d.add_text("SILKSCREEN", ads_x + 1.4, py - 0.45, 1.0, label)
        ads_pos[label] = (ads_x, py)

    # 4. Terminal Daya & Sensor (J1..J6)
    j1_x1, j1_x2, j1_y = 46.5, 51.58, 10.5
    d.add_rect("SILKSCREEN", j1_x1 - 2.6, j1_y - 3.2, 10.28, 6.4)
    d.add_text("SILKSCREEN", j1_x1 - 1.5, j1_y - 4.8, 1.2, "J1 5V IN")
    d.pads.append(Pad(j1_x1, j1_y, "5V", pad_dia=2.4, drill_dia=1.3, label="5V", square=True))
    d.pads.append(Pad(j1_x2, j1_y, "GND", pad_dia=2.4, drill_dia=1.3, label="GND"))
    d.add_text("SILKSCREEN", j1_x1 - 1.2, j1_y + 1.7, 1.0, "+5V")
    d.add_text("SILKSCREEN", j1_x2 - 1.5, j1_y + 1.7, 1.0, "GND")

    def add_3pin_header(ref: str, x: float, y_top: float, pins: list[tuple[str, str]], label_side: str = "left") -> list[tuple[float, float]]:
        d.add_rect("SILKSCREEN", x - 1.8, y_top - 2 * PITCH - 1.6, 3.6, 2 * PITCH + 3.2)
        d.add_text("SILKSCREEN", x - 5.5 if label_side == "left" else x + 2.2, y_top + 2.0, 1.2, ref)
        coords = []
        for idx, (lbl, net) in enumerate(pins):
            py = y_top - idx * PITCH
            d.pads.append(Pad(x, py, net, pad_dia=1.8, drill_dia=1.0, label=lbl, square=(idx == 0)))
            tx = x - 5.2 if label_side == "left" else x + 2.2
            d.add_text("SILKSCREEN", tx, py - 0.45, 0.95, lbl)
            coords.append((x, py))
        return coords

    # J2..J5 di tepi kanan X=84.0
    j2 = add_3pin_header("J2 pH-4502C", 84.0, 58.0, [("5V", "5V"), ("GND", "GND"), ("Po", "PH_RAW")])
    j3 = add_3pin_header("J3 TDS", 84.0, 44.0, [("VCC", "TDS_VCC"), ("GND", "GND"), ("A", "TDS_SIG")])
    j4 = add_3pin_header("J4 AB147", 84.0, 30.0, [("5V", "5V"), ("GND", "GND"), ("AO", "TURB_RAW")])
    j5 = add_3pin_header("J5 XKC-NPN", 84.0, 16.0, [("5V", "5V"), ("GND", "GND"), ("OUT", "XKC_OUT")])
    # J6 di tepi kiri X=7.0
    j6 = add_3pin_header("J6 DS18B20", 7.0, 58.0, [("3V3", "3V3"), ("DAT", "DS_DATA"), ("GND", "GND")], label_side="right")

    # 5. Resistor 1/4W (Jarak kaki 10.16 mm)
    def add_resistor_h(ref: str, x1: float, y: float, net1: str, net2: str, val: str) -> tuple[tuple[float, float], tuple[float, float]]:
        x2 = x1 + 10.16
        d.add_rect("SILKSCREEN", x1 + 1.5, y - 1.1, 7.16, 2.2)
        d.add_text("SILKSCREEN", x1 + 1.3, y + 1.5, 1.0, f"{ref} {val}")
        d.pads.append(Pad(x1, y, net1, pad_dia=1.75, drill_dia=0.9, label=f"{ref}_1"))
        d.pads.append(Pad(x2, y, net2, pad_dia=1.75, drill_dia=0.9, label=f"{ref}_2"))
        return (x1, y), (x2, y)

    # Divider pH di X=62.0..72.16 (R2 sejajar J2 GND=55.46, R1 sejajar J2 Po=52.92)
    r2_a, r2_b = add_resistor_h("R2", 62.0, 55.46, "ADS_A0", "GND", "10k")
    r1_a, r1_b = add_resistor_h("R1", 62.0, 52.92, "ADS_A0", "PH_RAW", "10k")

    # Divider Turbidity di X=62.0..72.16 (R4 sejajar J4 GND=27.46, R3 sejajar J4 AO=24.92)
    r4_a, r4_b = add_resistor_h("R4", 62.0, 27.46, "ADS_A2", "GND", "10k")
    r3_a, r3_b = add_resistor_h("R3", 62.0, 24.92, "ADS_A2", "TURB_RAW", "10k")

    # Pull-up DS18B20 (R6 4.7k) & XKC-Y25-NPN (R5 10k) di X=15.0..25.16
    r6_a, r6_b = add_resistor_h("R6", 15.0, 55.46, "DS_DATA", "3V3", "4.7k")
    r5_a, r5_b = add_resistor_h("R5", 15.0, 61.50, "XKC_OUT", "3V3", "10k")

    # =========================================================================
    # 6. ROUTING TEMBAGA BEBAS TABRAKAN (TRACE_BOTTOM=Merah, TRACE_TOP=Biru)
    # =========================================================================

    # --- A. GND BUS ---
    # Spine bawah (Y=5.5) + spine kanan (X=87.5)
    d.traces.append(Trace("GND", "TRACE_BOTTOM", [(j1_x2, j1_y), (51.58, 5.5), (87.5, 5.5), (87.5, 55.46), j2[1]], width=0.8))
    d.traces.append(Trace("GND", "TRACE_BOTTOM", [(87.5, 41.46), j3[1]], width=0.8))
    d.traces.append(Trace("GND", "TRACE_BOTTOM", [(87.5, 27.46), j4[1]], width=0.8))
    d.traces.append(Trace("GND", "TRACE_BOTTOM", [(87.5, 13.46), j5[1]], width=0.8))
    # ADS1115 GND & ADDR -> ke kanan spine GND lewat Y=67.2 pada TRACE_TOP (bebas dari 3V3 Y=64.5 & I2C TRACE_BOTTOM)
    d.traces.append(Trace("GND", "TRACE_TOP", [ads_pos["ADDR"], (45.2, ads_pos["ADDR"][1]), (45.2, ads_pos["GND"][1]), ads_pos["GND"]], width=0.6))
    d.traces.append(Trace("GND", "TRACE_TOP", [(45.2, ads_pos["GND"][1]), (45.2, 67.2), (87.5, 67.2)], width=0.7))
    d.traces.append(Trace("GND", "TRACE_BOTTOM", [(87.5, 67.2), (87.5, 55.46)], width=0.8))
    # Wemos G -> masuk ke bawah Y=5.5 lewat X=38.0 (TRACE_BOTTOM)
    d.traces.append(Trace("GND", "TRACE_BOTTOM", [wemos_pos["G"], (38.0, wemos_pos["G"][1]), (38.0, 5.5), (51.58, 5.5)], width=0.8))
    # J6 DS18B20 GND -> kiri X=3.5 lalu lewat bawah ke Y=5.5
    d.traces.append(Trace("GND", "TRACE_BOTTOM", [j6[2], (3.5, j6[2][1]), (3.5, 9.0), (15.0, 9.0), (15.0, 5.5), (38.0, 5.5)], width=0.8))
    # R2 & R4 lurus langsung ke J2 GND & J4 GND di TRACE_BOTTOM
    d.traces.append(Trace("GND", "TRACE_BOTTOM", [r2_b, j2[1]], width=0.6))
    d.traces.append(Trace("GND", "TRACE_BOTTOM", [r4_b, j4[1]], width=0.6))

    # --- B. 5V BUS (Semua di TRACE_TOP) ---
    d.traces.append(Trace("5V", "TRACE_TOP", [(j1_x1, j1_y), (46.5, 18.0), wemos_pos["5V"]], width=0.8))
    d.traces.append(Trace("5V", "TRACE_TOP", [(j1_x1, j1_y), (46.5, 8.0), (79.5, 8.0), (79.5, 58.0), j2[0]], width=0.8))
    d.traces.append(Trace("5V", "TRACE_TOP", [(79.5, 30.0), j4[0]], width=0.8))
    d.traces.append(Trace("5V", "TRACE_TOP", [(79.5, 16.0), j5[0]], width=0.8))

    # --- C. 3V3 BUS (TRACE_BOTTOM di X=10.0 & Y=64.5) ---
    d.traces.append(Trace("3V3", "TRACE_BOTTOM", [wemos_pos["3V3"], (10.0, wemos_pos["3V3"][1]), (10.0, 64.5), (48.0, 64.5), ads_pos["VDD"]], width=0.7))
    d.traces.append(Trace("3V3", "TRACE_BOTTOM", [j6[0], (10.0, j6[0][1])], width=0.7))
    d.traces.append(Trace("3V3", "TRACE_BOTTOM", [r6_b, (25.16, 61.5), (25.16, 64.5)], width=0.6))

    # --- D. I2C BUS (TRACE_BOTTOM lurus dari Wemos D1/D2 ke ADS1115 SCL/SDA) ---
    d.traces.append(Trace("I2C_SCL", "TRACE_BOTTOM", [wemos_pos["D1"], (40.5, wemos_pos["D1"][1]), (40.5, ads_pos["SCL"][1]), ads_pos["SCL"]], width=0.6))
    d.traces.append(Trace("I2C_SDA", "TRACE_BOTTOM", [wemos_pos["D2"], (43.0, wemos_pos["D2"][1]), (43.0, ads_pos["SDA"][1]), ads_pos["SDA"]], width=0.6))

    # --- E. SINYAL SENSOR ---
    # 1. pH-4502C (J2 Po -> R1 -> ADS A0 & R2)
    d.traces.append(Trace("PH_RAW", "TRACE_BOTTOM", [j2[2], r1_b], width=0.6))
    d.traces.append(Trace("ADS_A0", "TRACE_BOTTOM", [r1_a, r2_a], width=0.6))
    d.traces.append(Trace("ADS_A0", "TRACE_BOTTOM", [r1_a, (58.0, 52.92), (58.0, ads_pos["A0"][1]), ads_pos["A0"]], width=0.6))

    # 2. TDS SEN0244 (D5 -> J3 VCC lewat koridor bawah ADS1115 Y=32.2 di TOP; J3 A -> ADS A1 di BOTTOM)
    d.traces.append(Trace("TDS_VCC", "TRACE_BOTTOM", [wemos_pos["D5"], (16.8, wemos_pos["D5"][1]), (16.8, 38.2), (37.5, 38.2)], width=0.6))
    d.traces.append(Trace("TDS_VCC", "TRACE_TOP", [(37.5, 38.2), (37.5, 32.2), (76.5, 32.2), (76.5, 44.0)], width=0.6))
    d.traces.append(Trace("TDS_VCC", "TRACE_BOTTOM", [(76.5, 44.0), j3[0]], width=0.6))
    d.traces.append(Trace("TDS_SIG", "TRACE_BOTTOM", [ads_pos["A1"], (76.5, ads_pos["A1"][1]), (76.5, j3[2][1]), j3[2]], width=0.6))

    # 3. Turbidity AB147 (J4 AO -> R3 -> ADS A2 & R4)
    d.traces.append(Trace("TURB_RAW", "TRACE_BOTTOM", [j4[2], r3_b], width=0.6))
    d.traces.append(Trace("ADS_A2", "TRACE_BOTTOM", [r3_a, r4_a], width=0.6))
    d.traces.append(Trace("ADS_A2", "TRACE_BOTTOM", [r3_a, (58.0, 24.92), (58.0, ads_pos["A2"][1]), ads_pos["A2"]], width=0.6))

    # 4. XKC-Y25-NPN (Wemos D7 -> J5 OUT dengan jembatan pendek melompati GND X=38.0; D7 -> R5 di TOP)
    d.traces.append(Trace("XKC_OUT", "TRACE_BOTTOM", [wemos_pos["D7"], (21.5, wemos_pos["D7"][1]), (21.5, 14.2), (35.5, 14.2)], width=0.6))
    d.traces.append(Trace("XKC_OUT", "TRACE_TOP", [(35.5, 14.2), (43.5, 14.2)], width=0.6))
    d.traces.append(Trace("XKC_OUT", "TRACE_BOTTOM", [(43.5, 14.2), (76.5, 14.2), (76.5, j5[2][1]), j5[2]], width=0.6))
    d.traces.append(Trace("XKC_OUT", "TRACE_TOP", [wemos_pos["D7"], (19.5, wemos_pos["D7"][1]), (19.5, 59.5), (15.0, 59.5), r5_a], width=0.6))

    # 5. DS18B20 (J6 DATA -> R6 di TOP, R6 -> Wemos D6 di BOTTOM + jembatan pendek TOP di X=24.0 melewati TDS_VCC)
    d.traces.append(Trace("DS_DATA", "TRACE_TOP", [j6[1], r6_a], width=0.6))
    d.traces.append(Trace("DS_DATA", "TRACE_BOTTOM", [r6_a, (15.0, 49.5), (24.0, 49.5), (24.0, 40.5)], width=0.6))
    d.traces.append(Trace("DS_DATA", "TRACE_TOP", [(24.0, 40.5), (24.0, 36.0)], width=0.6))
    d.traces.append(Trace("DS_DATA", "TRACE_BOTTOM", [(24.0, 36.0), (24.0, wemos_pos["D6"][1]), wemos_pos["D6"]], width=0.6))

    # 6b. Tambahkan Via otomatis di setiap titik transisi TRACE_TOP <-> TRACE_BOTTOM yang belum punya Pad
    existing_pts = [(p.x, p.y) for p in d.pads]
    via_count = 0
    for tr in d.traces:
        if tr.layer != "TRACE_TOP":
            continue
        for vx, vy in (tr.points[0], tr.points[-1]):
            if any(math.hypot(vx - px, vy - py) < 0.15 for px, py in existing_pts):
                continue
            via_count += 1
            d.pads.append(Pad(vx, vy, tr.net, pad_dia=1.40, drill_dia=0.70, label=f"VIA{via_count}"))
            existing_pts.append((vx, vy))

    # 7. Dimensi CAD
    d.add_line("DIMENSIONS", 0.0, -5.0, BOARD_W, -5.0)
    d.add_line("DIMENSIONS", 0.0, -7.0, 0.0, -1.0)
    d.add_line("DIMENSIONS", BOARD_W, -7.0, BOARD_W, -1.0)
    d.add_text("DIMENSIONS", 38.0, -4.2, 2.0, "90.00 mm")

    d.add_line("DIMENSIONS", -5.0, 0.0, -5.0, BOARD_H)
    d.add_line("DIMENSIONS", -7.0, 0.0, -1.0, 0.0)
    d.add_line("DIMENSIONS", -7.0, BOARD_H, -1.0, BOARD_H)
    d.add_text("DIMENSIONS", -6.2, 28.0, 2.0, "70.00 mm", rot=90.0)

    return d


def write_dxf(design: CadDesign, path: Path) -> None:
    """Tulis file ASCII AutoCAD R12 DXF (AC1009) yang kompatibel universal."""
    layers = [
        ("BOARD_OUTLINE", 2),
        ("SILKSCREEN", 7),
        ("PADS_COPPER", 3),
        ("DRILL_HOLES", 4),
        ("TRACE_BOTTOM", 1),
        ("TRACE_TOP", 5),
        ("DIMENSIONS", 6),
    ]

    lines: list[str] = []
    emit = lines.append

    emit("0\nSECTION\n2\nHEADER")
    emit("9\n$ACADVER\n1\nAC1009")
    emit("9\n$INSUNITS\n70\n4")
    emit("9\n$EXTMIN\n10\n-10.0\n20\n-10.0\n30\n0.0")
    emit("9\n$EXTMAX\n10\n100.0\n20\n80.0\n30\n0.0")
    emit("0\nENDSEC")

    emit("0\nSECTION\n2\nTABLES")
    emit(f"0\nTABLE\n2\nLAYER\n70\n{len(layers)}")
    for name, color in layers:
        emit(f"0\nLAYER\n2\n{name}\n70\n0\n62\n{color}\n6\nCONTINUOUS")
    emit("0\nENDTAB\n0\nENDSEC")

    emit("0\nSECTION\n2\nENTITIES")

    for layer, x1, y1, x2, y2 in design.outlines:
        emit(f"0\nLINE\n8\n{layer}\n10\n{x1:.4f}\n20\n{y1:.4f}\n30\n0.0\n11\n{x2:.4f}\n21\n{y2:.4f}\n31\n0.0")

    for layer, cx, cy, r in design.circles:
        emit(f"0\nCIRCLE\n8\n{layer}\n10\n{cx:.4f}\n20\n{cy:.4f}\n30\n0.0\n40\n{r:.4f}")

    for pad in design.pads:
        emit(f"0\nCIRCLE\n8\nPADS_COPPER\n10\n{pad.x:.4f}\n20\n{pad.y:.4f}\n30\n0.0\n40\n{pad.pad_dia / 2:.4f}")
        emit(f"0\nCIRCLE\n8\nDRILL_HOLES\n10\n{pad.x:.4f}\n20\n{pad.y:.4f}\n30\n0.0\n40\n{pad.drill_dia / 2:.4f}")
        if pad.square:
            s = pad.pad_dia / 2
            for x1, y1, x2, y2 in [
                (pad.x - s, pad.y - s, pad.x + s, pad.y - s),
                (pad.x + s, pad.y - s, pad.x + s, pad.y + s),
                (pad.x + s, pad.y + s, pad.x - s, pad.y + s),
                (pad.x - s, pad.y + s, pad.x - s, pad.y - s),
            ]:
                emit(f"0\nLINE\n8\nPADS_COPPER\n10\n{x1:.4f}\n20\n{y1:.4f}\n30\n0.0\n11\n{x2:.4f}\n21\n{y2:.4f}\n31\n0.0")

    for tr in design.traces:
        emit(f"0\nPOLYLINE\n8\n{tr.layer}\n66\n1\n70\n0\n40\n{tr.width:.3f}\n41\n{tr.width:.3f}")
        for px, py in tr.points:
            emit(f"0\nVERTEX\n8\n{tr.layer}\n10\n{px:.4f}\n20\n{py:.4f}\n30\n0.0")
        emit("0\nSEQEND")

    for layer, x, y, h, text, rot in design.texts:
        emit(f"0\nTEXT\n8\n{layer}\n10\n{x:.4f}\n20\n{y:.4f}\n30\n0.0\n40\n{h:.3f}\n50\n{rot:.2f}\n1\n{text}")

    emit("0\nENDSEC\n0\nEOF")
    path.write_text("\n".join(lines) + "\n", encoding="ascii")


def write_svg_preview(design: CadDesign, path: Path) -> None:
    """Buat preview SVG 1:1 agar blueprint PCB bisa dilihat langsung tanpa AutoCAD."""
    scale = 10.0
    pad_x, pad_y = 12.0, 12.0
    w_px = (BOARD_W + 24.0) * scale
    h_px = (BOARD_H + 24.0) * scale

    def sx(x: float) -> float:
        return (x + pad_x) * scale

    def sy(y: float) -> float:
        return h_px - (y + pad_y) * scale

    color_map = {
        "BOARD_OUTLINE": "#facc15",
        "SILKSCREEN": "#e2e8f0",
        "PADS_COPPER": "#22c55e",
        "DRILL_HOLES": "#38bdf8",
        "TRACE_BOTTOM": "#ef4444",
        "TRACE_TOP": "#3b82f6",
        "DIMENSIONS": "#e879f9",
    }

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w_px:.0f} {h_px:.0f}" width="{w_px:.0f}" height="{h_px:.0f}" style="background:#0f172a;font-family:monospace;">',
        f'<rect x="{sx(0):.1f}" y="{sy(BOARD_H):.1f}" width="{BOARD_W * scale:.1f}" height="{BOARD_H * scale:.1f}" fill="#064e3b" fill-opacity="0.35" stroke="#facc15" stroke-width="2"/>',
    ]

    for layer, x1, y1, x2, y2 in design.outlines:
        c = color_map.get(layer, "#cbd5e1")
        sw = 1.8 if layer == "BOARD_OUTLINE" else 1.2
        parts.append(f'<line x1="{sx(x1):.1f}" y1="{sy(y1):.1f}" x2="{sx(x2):.1f}" y2="{sy(y2):.1f}" stroke="{c}" stroke-width="{sw}"/>')

    for tr in design.traces:
        c = color_map.get(tr.layer, "#ef4444")
        pts = " ".join(f"{sx(px):.1f},{sy(py):.1f}" for px, py in tr.points)
        dash = ' stroke-dasharray="6 3"' if tr.layer == "TRACE_TOP" else ""
        parts.append(
            f'<polyline points="{pts}" fill="none" stroke="{c}" stroke-width="{tr.width * scale:.1f}" stroke-linecap="round" stroke-linejoin="round"{dash}/>'
        )

    for pad in design.pads:
        parts.append(f'<circle cx="{sx(pad.x):.1f}" cy="{sy(pad.y):.1f}" r="{pad.pad_dia / 2 * scale:.1f}" fill="#22c55e" stroke="#15803d" stroke-width="1"/>')
        parts.append(f'<circle cx="{sx(pad.x):.1f}" cy="{sy(pad.y):.1f}" r="{pad.drill_dia / 2 * scale:.1f}" fill="#0f172a"/>')

    for layer, cx, cy, r in design.circles:
        c = color_map.get(layer, "#cbd5e1")
        fill = "#0f172a" if layer == "DRILL_HOLES" else "none"
        parts.append(f'<circle cx="{sx(cx):.1f}" cy="{sy(cy):.1f}" r="{r * scale:.1f}" fill="{fill}" stroke="{c}" stroke-width="1.2"/>')

    for layer, x, y, h, text, rot in design.texts:
        c = color_map.get(layer, "#f8fafc")
        tx, ty = sx(x), sy(y)
        tr_attr = f' transform="rotate({-rot:.1f} {tx:.1f} {ty:.1f})"' if abs(rot) > 0.1 else ""
        parts.append(f'<text x="{tx:.1f}" y="{ty:.1f}" fill="{c}" font-size="{max(h * scale, 10.0):.1f}"{tr_attr}>{text}</text>')

    parts.append("</svg>")
    path.write_text("\n".join(parts), encoding="utf-8")


def _seg_dist(ax: float, ay: float, bx: float, by: float, cx: float, cy: float, dx: float, dy: float) -> float:
    """Hitung jarak minimum antara dua segmen garis AB dan CD."""
    def ccw(p1x: float, p1y: float, p2x: float, p2y: float, p3x: float, p3y: float) -> float:
        return (p3y - p1y) * (p2x - p1x) - (p2y - p1y) * (p3x - p1x)

    def on_seg(px: float, py: float, qx: float, qy: float, rx: float, ry: float) -> bool:
        return min(px, rx) - 1e-6 <= qx <= max(px, rx) + 1e-6 and min(py, ry) - 1e-6 <= qy <= max(py, ry) + 1e-6

    d1, d2 = ccw(cx, cy, dx, dy, ax, ay), ccw(cx, cy, dx, dy, bx, by)
    d3, d4 = ccw(ax, ay, bx, by, cx, cy), ccw(ax, ay, bx, by, dx, dy)
    if ((d1 > 1e-9 and d2 < -1e-9) or (d1 < -1e-9 and d2 > 1e-9)) and ((d3 > 1e-9 and d4 < -1e-9) or (d3 < -1e-9 and d4 > 1e-9)):
        return 0.0
    if abs(d1) < 1e-9 and on_seg(cx, cy, ax, ay, dx, dy):
        return 0.0
    if abs(d2) < 1e-9 and on_seg(cx, cy, bx, by, dx, dy):
        return 0.0
    if abs(d3) < 1e-9 and on_seg(ax, ay, cx, cy, bx, by):
        return 0.0
    if abs(d4) < 1e-9 and on_seg(ax, ay, dx, dy, bx, by):
        return 0.0

    def pt_seg(px: float, py: float, x1: float, y1: float, x2: float, y2: float) -> float:
        vx, vy = x2 - x1, y2 - y1
        l2 = vx * vx + vy * vy
        if l2 < 1e-12:
            return math.hypot(px - x1, py - y1)
        t = max(0.0, min(1.0, ((px - x1) * vx + (py - y1) * vy) / l2))
        return math.hypot(px - (x1 + t * vx), py - (y1 + t * vy))

    return min(
        pt_seg(ax, ay, cx, cy, dx, dy),
        pt_seg(bx, by, cx, cy, dx, dy),
        pt_seg(cx, cy, ax, ay, bx, by),
        pt_seg(dx, dy, ax, ay, bx, by),
    )


def run_drc(design: CadDesign) -> list[str]:
    """Cek tabrakan antar jalur net berbeda pada layer tembaga yang sama."""
    issues: list[str] = []
    segs: list[tuple[str, str, float, float, float, float, float]] = []
    for tr in design.traces:
        for i in range(len(tr.points) - 1):
            x1, y1 = tr.points[i]
            x2, y2 = tr.points[i + 1]
            segs.append((tr.net, tr.layer, x1, y1, x2, y2, tr.width))

    for i in range(len(segs)):
        n1, l1, ax, ay, bx, by, w1 = segs[i]
        for j in range(i + 1, len(segs)):
            n2, l2, cx, cy, dx, dy, w2 = segs[j]
            if l1 != l2 or n1 == n2:
                continue
            dist = _seg_dist(ax, ay, bx, by, cx, cy, dx, dy)
            edge_gap = dist - (w1 + w2) / 2.0
            if edge_gap < 0.25:
                issues.append(f"[{l1}] {n1} <-> {n2} terlalu dekat/tabrakan (gap={edge_gap:.2f} mm)")

    for net, layer, x1, y1, x2, y2, w in segs:
        for pad in design.pads:
            if pad.net == net:
                continue
            dist = _seg_dist(pad.x, pad.y, pad.x, pad.y, x1, y1, x2, y2)
            gap = dist - (pad.pad_dia / 2.0 + w / 2.0)
            if gap < 0.20:
                issues.append(f"[{layer}] Trace {net} menabrak Pad {pad.label}({pad.net}) di ({pad.x:.1f},{pad.y:.1f}) gap={gap:.2f} mm")
    return issues


def main() -> None:
    out_dir = Path(__file__).resolve().parent
    design = build_design()
    issues = run_drc(design)
    dxf_path = out_dir / "water_monitor_pcb.dxf"
    svg_path = out_dir / "water_monitor_pcb_preview.svg"
    write_dxf(design, dxf_path)
    write_svg_preview(design, svg_path)
    print(f"DXF selesai: {dxf_path} ({len(design.pads)} pads, {len(design.traces)} traces)")
    print(f"SVG selesai: {svg_path}")
    if issues:
        print(f"DRC Peringatan ({len(issues)}):")
        for msg in issues:
            print(" -", msg)
    else:
        print("DRC OK: 0 tabrakan jalur/pad!")


if __name__ == "__main__":
    main()
