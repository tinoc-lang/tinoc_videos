//! Fast contact-sheet PNG generator (`--grid 4x4`) with timestamp badges.
//! Bypasses FFmpeg completely so visual QA runs in < 1–2s on Termux & CI.

use anyhow::Result;
use staticframe_core::{draw_fill_rect, palette, Canvas, Rgba, TextAlign, TextEngine, TextStyle, TinySkiaBackend};
use std::fs::File;
use std::io::BufWriter;
use std::path::Path;

pub fn parse_grid(spec: &str) -> Result<(usize, usize)> {
    let mut parts = spec.split(['x', 'X']);
    let cols: usize = parts
        .next()
        .ok_or_else(|| anyhow::anyhow!("invalid grid '{spec}' (expected COLSxROWS, e.g. 4x3)"))?
        .parse()?;
    let rows: usize = parts
        .next()
        .ok_or_else(|| anyhow::anyhow!("invalid grid '{spec}' (expected COLSxROWS, e.g. 4x3)"))?
        .parse()?;
    if cols == 0 || rows == 0 || cols > 10 || rows > 10 {
        anyhow::bail!("grid dimensions out of bounds: {cols}x{rows}");
    }
    Ok((cols, rows))
}

/// Render `cols * rows` sampled frames using `render_fn(backend, text, t)` into one PNG.
pub fn render_contact_sheet<F>(
    out_path: &Path,
    src_w: u32,
    src_h: u32,
    duration: f64,
    cols: usize,
    rows: usize,
    text: &mut TextEngine,
    mut render_fn: F,
) -> Result<()>
where
    F: FnMut(&mut TinySkiaBackend, &mut TextEngine, f64) -> Result<()>,
{
    let total_tiles = cols * rows;
    let gap = 12u32;
    // Scale tiles neatly so a 4x3 or 4x4 sheet stays crisp and lightweight (~1600–2000px wide)
    let tile_w = (1600u32 / cols as u32).clamp(240, 480);
    let tile_h = ((tile_w as f64 * src_h as f64) / src_w as f64).round() as u32;

    let sheet_w = cols as u32 * tile_w + (cols as u32 + 1) * gap;
    let sheet_h = rows as u32 * tile_h + (rows as u32 + 1) * gap;

    let mut sheet = TinySkiaBackend::new(sheet_w, sheet_h)?;
    sheet.clear(Rgba::rgb(10, 10, 13));

    let mut frame_buf = TinySkiaBackend::new(src_w, src_h)?;
    let label_style = TextStyle::mono(16.0, true, palette::TEXT).with_align(TextAlign::Left);

    for idx in 0..total_tiles {
        let frac = if total_tiles > 1 {
            (idx as f64 + 0.5) / total_tiles as f64
        } else {
            0.5
        };
        let t = (duration * frac).clamp(0.0, (duration - 0.05).max(0.0));
        render_fn(&mut frame_buf, text, t)?;

        let col = (idx % cols) as u32;
        let row = (idx / cols) as u32;
        let dx = gap + col * (tile_w + gap);
        let dy = gap + row * (tile_h + gap);

        blit_scaled_nearest(
            sheet.main.data_mut(),
            sheet_w,
            frame_buf.main.data(),
            src_w,
            src_h,
            dx,
            dy,
            tile_w,
            tile_h,
        );

        // Crisp timestamp chip in top-left of each tile
        let label = format!("{t:.2}s");
        draw_fill_rect(
            &mut sheet.main,
            dx as f32 + 8.0,
            dy as f32 + 8.0,
            78.0,
            26.0,
            staticframe_core::Rgba::new(22, 22, 26, 220),
        );
        text.draw_text(
            &mut sheet.main,
            &label,
            dx as f32 + 16.0,
            dy as f32 + 11.0,
            label_style,
            None,
        );
    }

    let file = File::create(out_path)?;
    let writer = BufWriter::new(file);
    let mut enc = png::Encoder::new(writer, sheet_w, sheet_h);
    enc.set_color(png::ColorType::Rgba);
    enc.set_depth(png::BitDepth::Eight);
    enc.set_compression(png::Compression::Fast);
    let mut w = enc.write_header()?;
    w.write_image_data(sheet.main.data())?;
    Ok(())
}

#[allow(clippy::too_many_arguments)]
fn blit_scaled_nearest(
    dst: &mut [u8],
    dst_stride_px: u32,
    src: &[u8],
    src_w: u32,
    src_h: u32,
    dx: u32,
    dy: u32,
    tile_w: u32,
    tile_h: u32,
) {
    for ty in 0..tile_h {
        let sy = ((ty as u64 * src_h as u64) / tile_h as u64) as u32;
        for tx in 0..tile_w {
            let sx = ((tx as u64 * src_w as u64) / tile_w as u64) as u32;
            let si = ((sy * src_w + sx) * 4) as usize;
            let di = (((dy + ty) * dst_stride_px + (dx + tx)) * 4) as usize;
            dst[di..di + 4].copy_from_slice(&src[si..si + 4]);
        }
    }
}
