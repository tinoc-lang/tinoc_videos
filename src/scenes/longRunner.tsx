import { Audio, Code, Layout, Rect, Txt, lines, makeScene2D } from '@revideo/2d';
import {
  all,
  createRef,
  easeInOutCubic,
  easeOutCubic,
  linear,
  useScene,
  useThread,
  waitFor,
} from '@revideo/core';
import { THEME } from '../shared/theme';
import { tinocHighlighter } from '../shared/tinocHighlighter';
import { terminalHighlighter } from '../shared/terminalHighlighter';
import type { EpisodeBeat, RenderData } from '../shared/types';

function getLangTag(filename: string): string {
  if (filename.endsWith('.c') || filename.endsWith('.h')) return 'c11';
  if (filename.endsWith('.sh')) return 'shell';
  return 'tinoc';
}

function getTerminalLabel(terminal: string, tone?: string): string {
  if (tone === 'error') {
    return terminal.includes('error[') ? 'COMPILER DIAGNOSTIC' : 'EXIT STATUS';
  }
  if (terminal.includes('tinoc[BUILD]')) return 'TINOC BUILD · C11';
  if (terminal.includes('tinoc[CHECK]')) return 'TINOC CHECK';
  if (terminal.includes('tinoc[TEST]')) return 'TINOC TEST';
  if (terminal.includes('Next Video') || terminal.includes('github.com/')) {
    return 'FREE BOOK & NEXT VIDEO';
  }
  if (tone === 'info') return 'TINOC RUN · MEMORY';
  return 'TINOC RUN';
}

function computeWideCodeFontSize(code: string): number {
  const lineList = code.split('\n');
  const maxLen = Math.max(1, ...lineList.map((l) => l.length));
  const count = lineList.length;
  let fs = 24;
  if (maxLen > 62) fs = 17;
  else if (maxLen > 52) fs = 19;
  else if (maxLen > 44) fs = 21;
  if (count > 16) fs = Math.min(fs, 17);
  else if (count > 12) fs = Math.min(fs, 19);
  else if (count > 9) fs = Math.min(fs, 21);
  return fs;
}

function computeWideTermFontSize(terminal: string): number {
  const lineList = terminal.split('\n');
  const maxLen = Math.max(1, ...lineList.map((l) => l.length));
  const count = lineList.length;
  let fs = 18;
  if (maxLen > 64) fs = 14;
  else if (maxLen > 54) fs = 16;
  if (count > 11) fs = Math.min(fs, 14);
  else if (count > 8) fs = Math.min(fs, 16);
  return fs;
}

/** Build bespoke Motion Canvas / rats159-style visual diagram nodes for each beat. */
function buildDiagram(diagramId: string): Layout {
  const wrap = (title: string, subtitle: string, children: any) => (
    <Layout
      direction={'column'}
      width={'100%'}
      height={'100%'}
      padding={[28, 30]}
      gap={22}
      justifyContent={'start'}
      alignItems={'stretch'}
      layout
    >
      <Layout direction={'column'} gap={6} layout>
        <Txt
          text={title}
          fontFamily={THEME.fontMono}
          fontSize={16}
          fontWeight={700}
          letterSpacing={1.6}
          fill={THEME.amberBright}
        />
        <Txt
          text={subtitle}
          fontFamily={THEME.fontSans}
          fontSize={26}
          fontWeight={700}
          fill={THEME.text}
        />
      </Layout>
      <Layout direction={'column'} gap={16} grow={1} justifyContent={'center'} layout>
        {children}
      </Layout>
    </Layout>
  );

  if (diagramId === 'c_int_lie') {
    const rows = [
      { label: 'C int (16-bit MCU)', size: '2 B', w: 180, color: THEME.rose },
      { label: 'C int (Linux x64)', size: '4 B', w: 340, color: THEME.orange },
      { label: 'C long (Windows x64)', size: '4 B', w: 340, color: THEME.rose },
      { label: 'C long (Linux x64)', size: '8 B', w: 620, color: THEME.orange },
      { label: 'Tinoc i32 (Everywhere)', size: '4 B', w: 340, color: THEME.emerald },
    ];
    return wrap(
      'VISUAL MODEL · WIDTH AMBIGUITY',
      'C Types Shift Across Platforms — Tinoc Never Does',
      <>
        {rows.map((r) => (
          <Layout direction={'column'} gap={7} layout>
            <Layout direction={'row'} justifyContent={'space-between'} layout>
              <Txt text={r.label} fontFamily={THEME.fontMono} fontSize={19} fontWeight={600} fill={THEME.textSoft} />
              <Txt text={r.size} fontFamily={THEME.fontMono} fontSize={19} fontWeight={700} fill={r.color} />
            </Layout>
            <Rect width={'100%'} height={22} radius={8} fill={'#1E222D'} layout alignItems={'center'}>
              <Rect width={r.w} height={22} radius={8} fill={r.color} />
            </Rect>
          </Layout>
        ))}
        <Rect
          padding={[14, 18]}
          radius={12}
          fill={'rgba(16, 185, 129, 0.10)'}
          stroke={'rgba(16, 185, 129, 0.45)'}
          lineWidth={1.5}
          layout
        >
          <Txt
            text={'Linux · macOS · Windows · Termux → i32 is ALWAYS 4 bytes (32 bits)'}
            fontFamily={THEME.fontMono}
            fontSize={16}
            fontWeight={600}
            fill={THEME.emerald}
          />
        </Rect>
      </>
    ) as unknown as Layout;
  }

  if (diagramId === 'ram_boxes') {
    const cells = [
      { addr: '0', hex: '0x48', hi: false },
      { addr: '1', hex: '0x69', hi: false },
      { addr: '2', hex: '0x00', hi: false },
      { addr: '3', hex: '0x2A', hi: true },
      { addr: '4', hex: '0x00', hi: false },
      { addr: '5', hex: '0x00', hi: false },
      { addr: '6', hex: '0x00', hi: false },
      { addr: '7', hex: '0x01', hi: false },
    ];
    const bits = ['0', '0', '1', '0', '1', '0', '1', '0'];
    const weights = ['128', '64', '32', '16', '8', '4', '2', '1'];
    return wrap(
      'VISUAL MODEL · RAM HALLWAY',
      'Memory Is One Big Row of Numbered Byte Boxes',
      <>
        <Layout direction={'row'} gap={8} justifyContent={'center'} layout>
          {cells.map((c) => (
            <Layout direction={'column'} alignItems={'center'} gap={6} layout>
              <Txt text={`@${c.addr}`} fontFamily={THEME.fontMono} fontSize={15} fill={THEME.textMuted} />
              <Rect
                width={84}
                height={74}
                radius={10}
                fill={c.hi ? 'rgba(245, 158, 11, 0.18)' : '#1E222D'}
                stroke={c.hi ? THEME.amberBright : THEME.border}
                lineWidth={c.hi ? 2.5 : 1.5}
                alignItems={'center'}
                justifyContent={'center'}
                layout
              >
                <Txt
                  text={c.hex}
                  fontFamily={THEME.fontMono}
                  fontSize={21}
                  fontWeight={700}
                  fill={c.hi ? THEME.amberBright : THEME.text}
                />
              </Rect>
            </Layout>
          ))}
        </Layout>

        <Rect
          padding={[18, 20]}
          radius={14}
          fill={'#1A1D26'}
          stroke={THEME.amber}
          lineWidth={1.5}
          direction={'column'}
          gap={12}
          layout
        >
          <Txt
            text={'ZOOM IN · Address 3 (0x2A) = 1 Byte = 8 Bits = 42'}
            fontFamily={THEME.fontMono}
            fontSize={17}
            fontWeight={700}
            fill={THEME.amberBright}
          />
          <Layout direction={'row'} gap={8} justifyContent={'center'} layout>
            {bits.map((b, idx) => (
              <Layout direction={'column'} alignItems={'center'} gap={4} layout>
                <Rect
                  width={76}
                  height={56}
                  radius={8}
                  fill={b === '1' ? 'rgba(16, 185, 129, 0.22)' : '#14171F'}
                  stroke={b === '1' ? THEME.emerald : THEME.borderSubtle}
                  lineWidth={1.5}
                  alignItems={'center'}
                  justifyContent={'center'}
                  layout
                >
                  <Txt
                    text={b}
                    fontFamily={THEME.fontMono}
                    fontSize={26}
                    fontWeight={800}
                    fill={b === '1' ? THEME.emerald : THEME.textMuted}
                  />
                </Rect>
                <Txt text={weights[idx]} fontFamily={THEME.fontMono} fontSize={14} fill={THEME.textMuted} />
              </Layout>
            ))}
          </Layout>
          <Txt
            text={'32 + 8 + 2 = 42   ·   2⁸ = 256 possible patterns (0..255)'}
            fontFamily={THEME.fontMono}
            fontSize={16}
            fill={THEME.textSoft}
          />
        </Rect>

        <Layout direction={'row'} gap={14} layout>
          <Rect grow={1} padding={[14, 18]} radius={12} fill={'rgba(56, 189, 248, 0.10)'} stroke={'rgba(56, 189, 248, 0.4)'} lineWidth={1.5} layout>
            <Txt text={'1. How many bytes to grab?'} fontFamily={THEME.fontSans} fontSize={19} fontWeight={700} fill={THEME.cyan} />
          </Rect>
          <Rect grow={1} padding={[14, 18]} radius={12} fill={'rgba(192, 132, 252, 0.10)'} stroke={'rgba(192, 132, 252, 0.4)'} lineWidth={1.5} layout>
            <Txt text={'2. How to read those bits?'} fontFamily={THEME.fontSans} fontSize={19} fontWeight={700} fill={THEME.violet} />
          </Rect>
        </Layout>
      </>
    ) as unknown as Layout;
  }

  if (diagramId === 'signed_unsigned') {
    const typeRows = [
      { g: 'Signed', t: 'i8 · i16 · i32 · i64 · isize', s: '1, 2, 4, 8, ptr', c: THEME.cyan },
      { g: 'Unsigned', t: 'u8 · u16 · u32 · u64 · usize', s: '1, 2, 4, 8, ptr', c: THEME.emerald },
      { g: 'Floats', t: 'f32 · f64  (IEEE 754)', s: '4 B · 8 B', c: THEME.amberBright },
      { g: 'Other', t: 'bool (1B) · char (1B) · str (16B) · void (0B)', s: 'exact', c: THEME.violet },
    ];
    return wrap(
      'VISUAL MODEL · FIXED-WIDTH PRIMITIVES',
      'Signed (i) vs. Unsigned (u) — Exact Bit Widths',
      <>
        <Rect padding={[16, 20]} radius={12} fill={'#1A1D26'} stroke={THEME.border} lineWidth={1.5} direction={'column'} gap={12} layout>
          <Layout direction={'row'} justifyContent={'space-between'} layout>
            <Txt text={'i8  (Signed · 1 byte)'} fontFamily={THEME.fontMono} fontSize={18} fontWeight={700} fill={THEME.rose} />
            <Txt text={'-128  to  +127'} fontFamily={THEME.fontMono} fontSize={18} fontWeight={700} fill={THEME.text} />
          </Layout>
          <Layout direction={'row'} gap={6} layout>
            <Rect width={90} height={36} radius={6} fill={THEME.rose} alignItems={'center'} justifyContent={'center'} layout>
              <Txt text={'SIGN'} fontFamily={THEME.fontMono} fontSize={14} fontWeight={800} fill={'#111216'} />
            </Rect>
            <Rect grow={1} height={36} radius={6} fill={'rgba(56, 189, 248, 0.25)'} stroke={THEME.cyan} lineWidth={1.5} alignItems={'center'} justifyContent={'center'} layout>
              <Txt text={'7 value bits'} fontFamily={THEME.fontMono} fontSize={15} fontWeight={700} fill={THEME.cyan} />
            </Rect>
          </Layout>
          <Layout direction={'row'} justifyContent={'space-between'} marginTop={6} layout>
            <Txt text={'u8  (Unsigned · 1 byte)'} fontFamily={THEME.fontMono} fontSize={18} fontWeight={700} fill={THEME.emerald} />
            <Txt text={'0  to  255  (2× positive range)'} fontFamily={THEME.fontMono} fontSize={18} fontWeight={700} fill={THEME.emerald} />
          </Layout>
          <Rect width={'100%'} height={36} radius={6} fill={'rgba(16, 185, 129, 0.25)'} stroke={THEME.emerald} lineWidth={1.5} alignItems={'center'} justifyContent={'center'} layout>
            <Txt text={'All 8 bits store value  (300 overflows → compile error!)'} fontFamily={THEME.fontMono} fontSize={15} fontWeight={700} fill={THEME.emerald} />
          </Rect>
        </Rect>

        <Layout direction={'column'} gap={10} layout>
          {typeRows.map((r) => (
            <Rect padding={[12, 16]} radius={10} fill={'#1A1D26'} stroke={THEME.borderSubtle} lineWidth={1} direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
              <Txt text={r.g} fontFamily={THEME.fontMono} fontSize={16} fontWeight={700} fill={r.c} width={105} />
              <Txt text={r.t} fontFamily={THEME.fontMono} fontSize={16} fill={THEME.text} grow={1} />
              <Txt text={r.s} fontFamily={THEME.fontMono} fontSize={15} fill={THEME.textMuted} />
            </Rect>
          ))}
        </Layout>
      </>
    ) as unknown as Layout;
  }

  if (diagramId === 'hex_rgb') {
    return wrap(
      'VISUAL MODEL · NUMBER BASES',
      '2 Hex Digits = 1 Byte · Underscores Keep Bits Readable',
      <>
        <Rect padding={[20, 22]} radius={14} fill={'#1A1D26'} stroke={THEME.amber} lineWidth={1.5} direction={'column'} gap={14} layout>
          <Layout direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
            <Txt text={'0xFF_88_00'} fontFamily={THEME.fontMono} fontSize={28} fontWeight={800} fill={THEME.amberBright} />
            <Rect width={130} height={42} radius={10} fill={'#FF8800'} alignItems={'center'} justifyContent={'center'} layout>
              <Txt text={'#FF8800'} fontFamily={THEME.fontMono} fontSize={17} fontWeight={800} fill={'#111216'} />
            </Rect>
          </Layout>
          <Layout direction={'row'} gap={12} layout>
            <Rect grow={1} padding={[14, 12]} radius={10} fill={'rgba(244, 63, 94, 0.16)'} stroke={THEME.rose} lineWidth={1.5} direction={'column'} alignItems={'center'} gap={4} layout>
              <Txt text={'0xFF'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={800} fill={THEME.rose} />
              <Txt text={'Red = 255'} fontFamily={THEME.fontSans} fontSize={16} fill={THEME.textSoft} />
            </Rect>
            <Rect grow={1} padding={[14, 12]} radius={10} fill={'rgba(16, 185, 129, 0.16)'} stroke={THEME.emerald} lineWidth={1.5} direction={'column'} alignItems={'center'} gap={4} layout>
              <Txt text={'0x88'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={800} fill={THEME.emerald} />
              <Txt text={'Green = 136'} fontFamily={THEME.fontSans} fontSize={16} fill={THEME.textSoft} />
            </Rect>
            <Rect grow={1} padding={[14, 12]} radius={10} fill={'rgba(56, 189, 248, 0.16)'} stroke={THEME.cyan} lineWidth={1.5} direction={'column'} alignItems={'center'} gap={4} layout>
              <Txt text={'0x00'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={800} fill={THEME.cyan} />
              <Txt text={'Blue = 0'} fontFamily={THEME.fontSans} fontSize={16} fill={THEME.textSoft} />
            </Rect>
          </Layout>
        </Rect>

        <Layout direction={'row'} gap={14} layout>
          <Rect grow={1} padding={[16, 18]} radius={12} fill={'#1A1D26'} stroke={THEME.border} lineWidth={1.5} direction={'column'} gap={8} layout>
            <Txt text={'BINARY (0b)'} fontFamily={THEME.fontMono} fontSize={14} fontWeight={700} fill={THEME.cyan} />
            <Txt text={'0b1010_0101'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} fill={THEME.text} />
            <Txt text={'= 0xA5 = 165 (bitmask flags)'} fontFamily={THEME.fontMono} fontSize={15} fill={THEME.textMuted} />
          </Rect>
          <Rect grow={1} padding={[16, 18]} radius={12} fill={'#1A1D26'} stroke={THEME.border} lineWidth={1.5} direction={'column'} gap={8} layout>
            <Txt text={'OCTAL (0o)'} fontFamily={THEME.fontMono} fontSize={14} fontWeight={700} fill={THEME.violet} />
            <Txt text={'0o755'} fontFamily={THEME.fontMono} fontSize={22} fontWeight={700} fill={THEME.text} />
            <Txt text={'= 493 (rwx r-x r-x perms)'} fontFamily={THEME.fontMono} fontSize={15} fill={THEME.textMuted} />
          </Rect>
        </Layout>
      </>
    ) as unknown as Layout;
  }

  if (diagramId === 'let_mut_const') {
    const cards = [
      {
        kw: 'let',
        tag: 'IMMUTABLE BY DEFAULT',
        desc: 'Set once, never reassigned. Accidental edits fail at compile time.',
        color: THEME.amberBright,
        bg: 'rgba(245, 158, 11, 0.10)',
      },
      {
        kw: 'mut',
        tag: 'EXPLICITLY MUTABLE',
        desc: 'Opt-in reassignment. Instantly shows readers where state changes.',
        color: THEME.cyan,
        bg: 'rgba(56, 189, 248, 0.10)',
      },
      {
        kw: 'const',
        tag: 'COMPILE-TIME CONSTANT',
        desc: 'Evaluated at build time and baked straight into the binary.',
        color: THEME.emerald,
        bg: 'rgba(16, 185, 129, 0.10)',
      },
    ];
    return wrap(
      'VISUAL MODEL · BINDING SAFETY',
      'Decide Up Front Whether a Value Can Change',
      <>
        {cards.map((c) => (
          <Rect padding={[18, 22]} radius={14} fill={c.bg} stroke={c.color} lineWidth={1.5} direction={'column'} gap={8} layout>
            <Layout direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
              <Txt text={c.kw} fontFamily={THEME.fontMono} fontSize={28} fontWeight={800} fill={c.color} />
              <Txt text={c.tag} fontFamily={THEME.fontMono} fontSize={14} fontWeight={700} letterSpacing={1.2} fill={c.color} />
            </Layout>
            <Txt text={c.desc} fontFamily={THEME.fontSans} fontSize={19} fill={THEME.textSoft} />
          </Rect>
        ))}
      </>
    ) as unknown as Layout;
  }

  if (diagramId === 'str_fat_ptr') {
    const bars = [
      { t: 'bool / char / i8', b: '1 B', w: 45, c: THEME.textSoft },
      { t: 'i32 / f32', b: '4 B', w: 165, c: THEME.cyan },
      { t: 'i64 / f64 / usize', b: '8 B', w: 320, c: THEME.emerald },
      { t: 'str (ptr + len)', b: '16 B', w: 620, c: THEME.amberBright },
    ];
    return wrap(
      'VISUAL MODEL · THE 16-BYTE STRING SECRET',
      'Fat Pointer (ptr + len) vs. C Null-Terminated Scan',
      <>
        <Layout direction={'column'} gap={10} layout>
          {bars.map((b) => (
            <Layout direction={'row'} alignItems={'center'} gap={12} layout>
              <Txt text={b.t} fontFamily={THEME.fontMono} fontSize={16} fill={THEME.textSoft} width={185} />
              <Rect width={b.w} height={24} radius={7} fill={b.c} />
              <Txt text={b.b} fontFamily={THEME.fontMono} fontSize={17} fontWeight={700} fill={b.c} />
            </Layout>
          ))}
        </Layout>

        <Rect padding={[18, 20]} radius={14} fill={'#1A1D26'} stroke={THEME.amber} lineWidth={1.5} direction={'column'} gap={12} layout>
          <Txt text={'TINOC str = ALWAYS 16 BYTES ON 64-BIT CPU'} fontFamily={THEME.fontMono} fontSize={15} fontWeight={700} fill={THEME.amberBright} />
          <Layout direction={'row'} gap={10} layout>
            <Rect grow={1} padding={[14, 16]} radius={10} fill={'rgba(56, 189, 248, 0.16)'} stroke={THEME.cyan} lineWidth={1.5} direction={'column'} alignItems={'center'} gap={4} layout>
              <Txt text={'ptr (8 bytes)'} fontFamily={THEME.fontMono} fontSize={19} fontWeight={700} fill={THEME.cyan} />
              <Txt text={'address of first byte'} fontFamily={THEME.fontSans} fontSize={15} fill={THEME.textSoft} />
            </Rect>
            <Rect grow={1} padding={[14, 16]} radius={10} fill={'rgba(16, 185, 129, 0.16)'} stroke={THEME.emerald} lineWidth={1.5} direction={'column'} alignItems={'center'} gap={4} layout>
              <Txt text={'len (8 bytes)'} fontFamily={THEME.fontMono} fontSize={19} fontWeight={700} fill={THEME.emerald} />
              <Txt text={'O(1) instant length'} fontFamily={THEME.fontSans} fontSize={15} fill={THEME.textSoft} />
            </Rect>
          </Layout>
          <Txt
            text={'"Hi" (len=2)  OR  1,000-word essay (len=5840)  →  BOTH 16 bytes!'}
            fontFamily={THEME.fontMono}
            fontSize={16}
            fontWeight={600}
            fill={THEME.text}
          />
        </Rect>

        <Rect padding={[12, 16]} radius={10} fill={'rgba(244, 63, 94, 0.10)'} stroke={'rgba(244, 63, 94, 0.4)'} lineWidth={1} layout>
          <Txt text={'C char*: must scan byte-by-byte until \\0 (O(n), unsafe buffer overruns)'} fontFamily={THEME.fontMono} fontSize={15} fill={THEME.rose} />
        </Rect>
      </>
    ) as unknown as Layout;
  }

  if (diagramId === 'ieee754_bitcast') {
    return wrap(
      'VISUAL MODEL · @cast vs. @bit_cast',
      'Same 32 Raw Bits in RAM — Two Completely Different Values',
      <>
        <Rect padding={[16, 20]} radius={12} fill={'rgba(56, 189, 248, 0.10)'} stroke={THEME.cyan} lineWidth={1.5} direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
          <Txt text={'@cast(f64, 7) / 2.0'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={700} fill={THEME.cyan} />
          <Txt text={'converts VALUE → 3.5'} fontFamily={THEME.fontMono} fontSize={18} fontWeight={700} fill={THEME.text} />
        </Rect>

        <Rect padding={[20, 22]} radius={14} fill={'#1A1D26'} stroke={THEME.amberBright} lineWidth={2} direction={'column'} gap={16} layout>
          <Layout direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
            <Txt text={'IEEE-754 32-BIT REGISTER'} fontFamily={THEME.fontMono} fontSize={15} fontWeight={700} fill={THEME.amberBright} />
            <Txt text={'as f32 = 1.0'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={800} fill={THEME.emerald} />
          </Layout>

          <Layout direction={'row'} gap={8} layout>
            <Rect width={74} padding={[14, 6]} radius={8} fill={'rgba(244, 63, 94, 0.22)'} stroke={THEME.rose} lineWidth={1.5} direction={'column'} alignItems={'center'} gap={4} layout>
              <Txt text={'0'} fontFamily={THEME.fontMono} fontSize={24} fontWeight={800} fill={THEME.rose} />
              <Txt text={'SIGN (1)'} fontFamily={THEME.fontMono} fontSize={11} fill={THEME.rose} />
            </Rect>
            <Rect width={235} padding={[14, 8]} radius={8} fill={'rgba(56, 189, 248, 0.22)'} stroke={THEME.cyan} lineWidth={1.5} direction={'column'} alignItems={'center'} gap={4} layout>
              <Txt text={'01111111'} fontFamily={THEME.fontMono} fontSize={24} fontWeight={800} fill={THEME.cyan} />
              <Txt text={'EXPONENT (8 bits = 127)'} fontFamily={THEME.fontMono} fontSize={12} fill={THEME.cyan} />
            </Rect>
            <Rect grow={1} padding={[14, 8]} radius={8} fill={'rgba(16, 185, 129, 0.18)'} stroke={THEME.emerald} lineWidth={1.5} direction={'column'} alignItems={'center'} gap={4} layout>
              <Txt text={'00000000000000000000000'} fontFamily={THEME.fontMono} fontSize={17} fontWeight={800} fill={THEME.emerald} />
              <Txt text={'MANTISSA (23 bits = 0)'} fontFamily={THEME.fontMono} fontSize={12} fill={THEME.emerald} />
            </Rect>
          </Layout>

          <Rect padding={[14, 18]} radius={10} fill={'rgba(245, 158, 11, 0.14)'} stroke={THEME.amber} lineWidth={1.5} direction={'row'} justifyContent={'space-between'} alignItems={'center'} layout>
            <Txt text={'@bit_cast(u32, 1.0f32)'} fontFamily={THEME.fontMono} fontSize={19} fontWeight={700} fill={THEME.amberBright} />
            <Txt text={'1,065,353,216'} fontFamily={THEME.fontMono} fontSize={24} fontWeight={800} fill={THEME.text} />
          </Rect>
          <Txt text={'Zero bits moved in RAM — only the compiler view changed.'} fontFamily={THEME.fontSans} fontSize={17} fill={THEME.textSoft} />
        </Rect>
      </>
    ) as unknown as Layout;
  }

  // float_trap_sequel
  return wrap(
    'WATCH OUT · THE FLOAT MONEY TRAP',
    'Never Store Money as f64 — Use Integer Cents (i64)',
    <>
      <Layout direction={'row'} gap={14} layout>
        <Rect grow={1} padding={[18, 18]} radius={12} fill={'rgba(244, 63, 94, 0.12)'} stroke={THEME.rose} lineWidth={1.5} direction={'column'} gap={8} layout>
          <Txt text={'✗ AVOID FOR MONEY'} fontFamily={THEME.fontMono} fontSize={14} fontWeight={800} fill={THEME.rose} />
          <Txt text={'0.1 + 0.2 == 0.3'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={700} fill={THEME.text} />
          <Txt text={'→ false (binary float)'} fontFamily={THEME.fontMono} fontSize={17} fontWeight={700} fill={THEME.rose} />
        </Rect>
        <Rect grow={1} padding={[18, 18]} radius={12} fill={'rgba(16, 185, 129, 0.12)'} stroke={THEME.emerald} lineWidth={1.5} direction={'column'} gap={8} layout>
          <Txt text={'✓ EXACT CENTS (i64)'} fontFamily={THEME.fontMono} fontSize={14} fontWeight={800} fill={THEME.emerald} />
          <Txt text={'let cents: i64 = 1999;'} fontFamily={THEME.fontMono} fontSize={20} fontWeight={700} fill={THEME.text} />
          <Txt text={'→ $19.99 (zero drift)'} fontFamily={THEME.fontMono} fontSize={17} fontWeight={700} fill={THEME.emerald} />
        </Rect>
      </Layout>

      <Rect padding={[22, 24]} radius={16} fill={'#1A1D26'} stroke={THEME.amberBright} lineWidth={2} direction={'column'} gap={14} layout>
        <Txt text={'COMING NEXT ON THIS CHANNEL'} fontFamily={THEME.fontMono} fontSize={15} fontWeight={700} letterSpacing={1.5} fill={THEME.amberBright} />
        <Txt text={'Tinoc  vs.  C  vs.  Zig'} fontFamily={THEME.fontSans} fontSize={36} fontWeight={800} fill={THEME.text} />
        <Layout direction={'row'} gap={10} layout>
          <Rect padding={[8, 14]} radius={8} fill={'rgba(245, 158, 11, 0.16)'} layout>
            <Txt text={'Compile Speed'} fontFamily={THEME.fontMono} fontSize={15} fontWeight={700} fill={THEME.amberBright} />
          </Rect>
          <Rect padding={[8, 14]} radius={8} fill={'rgba(56, 189, 248, 0.16)'} layout>
            <Txt text={'Memory Safety'} fontFamily={THEME.fontMono} fontSize={15} fontWeight={700} fill={THEME.cyan} />
          </Rect>
          <Rect padding={[8, 14]} radius={8} fill={'rgba(16, 185, 129, 0.16)'} layout>
            <Txt text={'C11 Interop'} fontFamily={THEME.fontMono} fontSize={15} fontWeight={700} fill={THEME.emerald} />
          </Rect>
        </Layout>
        <Txt text={'Free Book (Web & PDF): tinoc-book.vercel.app'} fontFamily={THEME.fontMono} fontSize={16} fill={THEME.textSoft} />
      </Rect>
    </>
  ) as unknown as Layout;
}

export default makeScene2D('longRunner', function* (view) {
  const rawJson = useScene().variables.get('renderDataJson', '')();
  if (!rawJson) {
    throw new Error('longRunner requires renderDataJson variable');
  }
  const data = JSON.parse(rawJson) as RenderData;
  const screenW = 1920;
  const screenH = 1080;

  view.fill(THEME.bg);

  if (data.audioSrc) {
    view.add(<Audio src={data.audioSrc} play={true} />);
  }

  // Top progress bar
  const progressRef = createRef<Rect>();
  view.add(
    <Rect
      ref={progressRef}
      width={0}
      height={5}
      x={-screenW / 2}
      y={-screenH / 2 + 2.5}
      offsetX={-1}
      fill={THEME.amber}
    />
  );

  // Refs
  const headerRef = createRef<Layout>();
  const badgeTextRef = createRef<Txt>();
  const stepCounterRef = createRef<Txt>();
  const headlineRef = createRef<Txt>();
  const diagramCardRef = createRef<Rect>();
  const filenameRef = createRef<Txt>();
  const langTagRef = createRef<Txt>();
  const codeRef = createRef<Code>();
  const termCardRef = createRef<Rect>();
  const termAccentRef = createRef<Rect>();
  const termLabelRef = createRef<Txt>();
  const termCodeRef = createRef<Code>();

  const firstBeat = data.beats[0];
  const initCodeFs = computeWideCodeFontSize(firstBeat.code);
  const initTermFs = computeWideTermFontSize(firstBeat.terminal || ' ');

  // Main 1920x1080 widescreen container
  view.add(
    <Layout
      x={0}
      y={0}
      width={1800}
      height={980}
      direction={'column'}
      gap={24}
      layout
    >
      {/* Top Bar: Badge + Single-Line Headline + Beat Counter */}
      <Layout
        ref={headerRef}
        direction={'row'}
        alignItems={'center'}
        justifyContent={'space-between'}
        height={88}
        padding={[0, 4]}
        layout
      >
        <Layout direction={'column'} gap={8} alignItems={'start'} layout>
          <Layout direction={'row'} gap={14} alignItems={'center'} layout>
            <Rect
              padding={[6, 18]}
              radius={999}
              fill={'rgba(245, 158, 11, 0.12)'}
              stroke={'rgba(245, 158, 11, 0.55)'}
              lineWidth={1.5}
              layout
            >
              <Txt
                ref={badgeTextRef}
                text={firstBeat.badge}
                fontFamily={THEME.fontMono}
                fontSize={16}
                fontWeight={700}
                fill={THEME.amberBright}
                letterSpacing={1.4}
              />
            </Rect>
            <Txt
              ref={stepCounterRef}
              text={`01 / ${String(data.beats.length).padStart(2, '0')}`}
              fontFamily={THEME.fontMono}
              fontSize={16}
              fontWeight={600}
              fill={THEME.textMuted}
            />
          </Layout>
          <Txt
            ref={headlineRef}
            text={firstBeat.headline.replace(/\n/g, ' ')}
            fontFamily={THEME.fontSans}
            fontSize={40}
            fontWeight={800}
            fill={THEME.text}
          />
        </Layout>

        <Rect
          padding={[10, 20]}
          radius={12}
          fill={'#181B22'}
          stroke={THEME.border}
          lineWidth={1.5}
          layout
        >
          <Txt
            text={'TINOC · CHAPTER 2'}
            fontFamily={THEME.fontMono}
            fontSize={16}
            fontWeight={700}
            letterSpacing={1.4}
            fill={THEME.textSoft}
          />
        </Rect>
      </Layout>

      {/* Split 2-Column Motion Canvas Stage */}
      <Layout direction={'row'} gap={28} grow={1} alignItems={'stretch'} layout>
        {/* Left Column: Animated Visual Diagram Stage */}
        <Rect
          ref={diagramCardRef}
          width={860}
          radius={20}
          fill={'#151820'}
          stroke={THEME.border}
          lineWidth={1.5}
          clip
          shadowColor={'rgba(0, 0, 0, 0.45)'}
          shadowBlur={28}
          shadowOffsetY={10}
          layout
        >
          {buildDiagram(firstBeat.diagram || 'c_int_lie')}
        </Rect>

        {/* Right Column: Code Card + Real Verbatim Terminal Box */}
        <Layout direction={'column'} gap={20} grow={1} alignItems={'stretch'} layout>
          {/* Code Card */}
          <Rect
            grow={1}
            radius={20}
            fill={THEME.bgCard}
            stroke={THEME.border}
            lineWidth={1.5}
            direction={'column'}
            clip
            shadowColor={'rgba(0, 0, 0, 0.45)'}
            shadowBlur={28}
            shadowOffsetY={10}
            layout
          >
            <Rect
              width={'100%'}
              height={46}
              fill={THEME.bgHeader}
              padding={[0, 22]}
              alignItems={'center'}
              justifyContent={'space-between'}
              shrink={0}
              layout
            >
              <Txt
                ref={filenameRef}
                text={firstBeat.filename}
                fontFamily={THEME.fontMono}
                fontSize={18}
                fontWeight={600}
                fill={THEME.textSoft}
              />
              <Txt
                ref={langTagRef}
                text={getLangTag(firstBeat.filename)}
                fontFamily={THEME.fontMono}
                fontSize={16}
                fontWeight={700}
                fill={THEME.amber}
              />
            </Rect>
            <Layout
              width={'100%'}
              padding={[22, 26]}
              justifyContent={'start'}
              alignItems={'start'}
              grow={1}
              layout
            >
              <Code
                ref={codeRef}
                highlighter={tinocHighlighter}
                fontFamily={THEME.fontMono}
                fontSize={initCodeFs}
                lineHeight={Math.round(initCodeFs * 1.48)}
                code={firstBeat.code}
              />
            </Layout>
          </Rect>

          {/* Verbatim Tinoc Terminal Card */}
          <Rect
            ref={termCardRef}
            radius={16}
            fill={THEME.bgTerminal}
            stroke={THEME.borderSubtle}
            lineWidth={1.5}
            direction={'row'}
            alignItems={'stretch'}
            opacity={0}
            clip
            shrink={0}
            layout
          >
            <Rect
              ref={termAccentRef}
              width={6}
              alignSelf={'stretch'}
              fill={THEME.emerald}
              shrink={0}
            />
            <Layout
              direction={'column'}
              padding={[16, 22]}
              gap={8}
              grow={1}
              alignItems={'start'}
              layout
            >
              <Txt
                ref={termLabelRef}
                text={'TINOC RUN'}
                fontFamily={THEME.fontMono}
                fontSize={14}
                fontWeight={700}
                letterSpacing={1.5}
                fill={THEME.emerald}
              />
              <Code
                ref={termCodeRef}
                highlighter={terminalHighlighter}
                fontFamily={THEME.fontMono}
                fontSize={initTermFs}
                lineHeight={Math.round(initTermFs * 1.42)}
                code={''}
              />
            </Layout>
          </Rect>
        </Layout>
      </Layout>
    </Layout>
  );

  function* waitUntilTime(targetSec: number) {
    const delta = targetSec - useThread().time();
    if (delta > 0.004) {
      yield* waitFor(delta);
    }
  }

  function* runBeats() {
    let lastDiagram = firstBeat.diagram || 'c_int_lie';

    for (let i = 0; i < data.beats.length; i++) {
      const beat = data.beats[i];
      yield* waitUntilTime(beat.start);

      const nextFs = computeWideCodeFontSize(beat.code);
      const nextLh = Math.round(nextFs * 1.48);
      const nextDiagram = beat.diagram || lastDiagram;
      const diagramChanged = nextDiagram !== lastDiagram;

      if (i > 0) {
        const fadeOuts = [
          headerRef().opacity(0, 0.16, easeOutCubic),
          termCardRef().opacity(0, 0.16, easeOutCubic),
        ];
        if (diagramChanged) {
          fadeOuts.push(diagramCardRef().opacity(0, 0.18, easeOutCubic));
        }
        yield* all(...fadeOuts);

        badgeTextRef().text(beat.badge);
        stepCounterRef().text(
          `${String(i + 1).padStart(2, '0')} / ${String(data.beats.length).padStart(2, '0')}`
        );
        headlineRef().text(beat.headline.replace(/\n/g, ' '));
        filenameRef().text(beat.filename);
        langTagRef().text(getLangTag(beat.filename));

        if (diagramChanged) {
          diagramCardRef().removeChildren();
          diagramCardRef().add(buildDiagram(nextDiagram));
          lastDiagram = nextDiagram;
        }

        const morphTime = Math.min(0.55, beat.duration * 0.12);
        const fadeIns = [
          headerRef().opacity(1, 0.28, easeOutCubic),
          codeRef().fontSize(nextFs, morphTime, easeInOutCubic),
          codeRef().lineHeight(nextLh, morphTime, easeInOutCubic),
          codeRef().code(beat.code, morphTime, easeInOutCubic),
        ];
        if (diagramChanged) {
          fadeIns.push(diagramCardRef().opacity(1, 0.32, easeOutCubic));
        }
        yield* all(...fadeIns);
      }

      if (beat.highlightLines && beat.highlightLines.length > 0) {
        const sel = beat.highlightLines.map((ln) => lines(ln));
        yield* codeRef().selection(sel, 0.28, easeOutCubic);
      } else {
        yield* codeRef().selection(lines(0, 99), 0.24, easeOutCubic);
      }

      if (beat.terminal && beat.terminal.trim().length > 0) {
        const isErr = beat.terminalTone === 'error';
        const isInfo = beat.terminalTone === 'info';
        const toneColor = isErr ? THEME.rose : isInfo ? THEME.cyan : THEME.emerald;
        const tFs = computeWideTermFontSize(beat.terminal);

        termAccentRef().fill(toneColor);
        termLabelRef().fill(toneColor);
        termLabelRef().text(getTerminalLabel(beat.terminal, beat.terminalTone));
        termCodeRef().fontSize(tFs);
        termCodeRef().lineHeight(Math.round(tFs * 1.42));
        termCodeRef().code(beat.terminal);

        yield* termCardRef().opacity(1, 0.28, easeOutCubic);
      } else {
        termCodeRef().code('');
      }
    }

    yield* waitUntilTime(data.totalDuration);
  }

  yield;

  yield* all(
    progressRef().width(screenW, data.totalDuration, linear),
    runBeats()
  );
});
