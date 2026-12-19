//! Pure-Rust Flexbox layout adapter backed by `taffy 0.17` and `cosmic-text`
//! intrinsic text measurement — replaces Motion Canvas's hidden DOM `<div>` layout.

use crate::safe_area::SafeArea;
use staticframe_core::{TextEngine, TextStyle};
use taffy::prelude::*;
use taffy::LayoutOutput;

/// Computed absolute rectangle in framebuffer pixel coordinates.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ComputedRect {
    pub id: &'static str,
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
}

impl ComputedRect {
    #[inline]
    pub fn right(&self) -> f32 {
        self.x + self.w
    }

    #[inline]
    pub fn bottom(&self) -> f32 {
        self.y + self.h
    }

    #[inline]
    pub fn center_x(&self) -> f32 {
        self.x + self.w * 0.5
    }

    #[inline]
    pub fn center_y(&self) -> f32 {
        self.y + self.h * 0.5
    }

    pub fn overlaps(&self, other: &Self, tolerance: f32) -> bool {
        self.x + tolerance < other.right()
            && self.right() - tolerance > other.x
            && self.y + tolerance < other.bottom()
            && self.bottom() - tolerance > other.y
    }
}

/// Optional measurement payload attached to leaf nodes in `TaffyTree`.
pub enum NodeMeasure {
    Text {
        content: String,
        style: TextStyle,
    },
    Fixed {
        width: f32,
        height: f32,
    },
}

#[derive(Debug, Clone)]
pub struct LayoutIssue {
    pub kind: &'static str,
    pub message: String,
}

/// Lightweight, deterministic Flexbox solver for a single frame or slide.
pub struct FlexLayout {
    pub tree: TaffyTree<NodeMeasure>,
    names: Vec<(NodeId, &'static str)>,
}

impl Default for FlexLayout {
    fn default() -> Self {
        Self::new()
    }
}

impl FlexLayout {
    pub fn new() -> Self {
        Self {
            tree: TaffyTree::new(),
            names: Vec::new(),
        }
    }

    pub fn new_column(
        &mut self,
        id: &'static str,
        style: Style,
        children: &[NodeId],
    ) -> taffy::TaffyResult<NodeId> {
        let mut s = style;
        s.display = Display::Flex;
        s.flex_direction = FlexDirection::Column;
        let node = self.tree.new_with_children(s, children)?;
        self.names.push((node, id));
        Ok(node)
    }

    pub fn new_text(
        &mut self,
        id: &'static str,
        content: impl Into<String>,
        text_style: TextStyle,
        style: Style,
    ) -> taffy::TaffyResult<NodeId> {
        let node = self.tree.new_leaf_with_context(
            style,
            NodeMeasure::Text {
                content: content.into(),
                style: text_style,
            },
        )?;
        self.names.push((node, id));
        Ok(node)
    }

    pub fn new_fixed(
        &mut self,
        id: &'static str,
        width: f32,
        height: f32,
        style: Style,
    ) -> taffy::TaffyResult<NodeId> {
        let node = self
            .tree
            .new_leaf_with_context(style, NodeMeasure::Fixed { width, height })?;
        self.names.push((node, id));
        Ok(node)
    }

    /// Solve Flexbox layout inside `safe_area` using `cosmic-text` to measure text leaves.
    pub fn compute_in_safe_area(
        &mut self,
        root: NodeId,
        safe_area: &SafeArea,
        text: &mut TextEngine,
    ) -> taffy::TaffyResult<Vec<ComputedRect>> {
        let available = Size {
            width: AvailableSpace::Definite(safe_area.width()),
            height: AvailableSpace::Definite(safe_area.height()),
        };

        self.tree.compute_layout_with_measure(
            root,
            available,
            |inputs, _node_id, node_context, _style| {
                let Some(ctx) = node_context else {
                    return LayoutOutput::HIDDEN;
                };
                let size = match ctx {
                    NodeMeasure::Fixed { width, height } => Size {
                        width: inputs.known_dimensions.width.unwrap_or(*width),
                        height: inputs.known_dimensions.height.unwrap_or(*height),
                    },
                    NodeMeasure::Text { content, style } => {
                        let max_w = inputs.known_dimensions.width.or(match inputs.available_space.width {
                            AvailableSpace::Definite(w) => Some(w),
                            _ => None,
                        });
                        let (mw, mh) = text.measure(content, *style, max_w);
                        Size {
                            width: inputs.known_dimensions.width.unwrap_or(mw),
                            height: inputs.known_dimensions.height.unwrap_or(mh),
                        }
                    }
                };
                LayoutOutput::from_outer_size(size)
            },
        )?;

        let mut out = Vec::with_capacity(self.names.len());
        self.collect_absolute(root, safe_area.x(), safe_area.y(), &mut out)?;
        Ok(out)
    }

    fn collect_absolute(
        &self,
        node: NodeId,
        origin_x: f32,
        origin_y: f32,
        out: &mut Vec<ComputedRect>,
    ) -> taffy::TaffyResult<()> {
        let l = self.tree.layout(node)?;
        let abs_x = origin_x + l.location.x;
        let abs_y = origin_y + l.location.y;

        if let Some((_, id)) = self.names.iter().find(|(n, _)| *n == node) {
            out.push(ComputedRect {
                id,
                x: abs_x,
                y: abs_y,
                w: l.size.width,
                h: l.size.height,
            });
        }

        for child in self.tree.children(node)? {
            self.collect_absolute(child, abs_x, abs_y, out)?;
        }
        Ok(())
    }
}

/// Validate that every named leaf rectangle stays inside `safe_area` and that
/// sibling leaf rectangles do not overlap unintentionally.
pub fn validate_rects(rects: &[ComputedRect], safe_area: &SafeArea, root_id: &str) -> Vec<LayoutIssue> {
    let mut issues = Vec::new();
    let tol = 1.5_f32;

    for r in rects {
        if r.id == root_id {
            continue;
        }
        if r.x < safe_area.x() - tol
            || r.y < safe_area.y() - tol
            || r.right() > safe_area.x() + safe_area.width() + tol
            || r.bottom() > safe_area.y() + safe_area.height() + tol
        {
            issues.push(LayoutIssue {
                kind: "overflow",
                message: format!(
                    "node '{}' ({:.0},{:.0} {:.0}x{:.0}) overflows SafeArea ({:.0},{:.0} {:.0}x{:.0})",
                    r.id,
                    r.x,
                    r.y,
                    r.w,
                    r.h,
                    safe_area.x(),
                    safe_area.y(),
                    safe_area.width(),
                    safe_area.height()
                ),
            });
        }
    }

    let leaves: Vec<&ComputedRect> = rects.iter().filter(|r| r.id != root_id).collect();
    for i in 0..leaves.len() {
        for j in (i + 1)..leaves.len() {
            if leaves[i].overlaps(leaves[j], tol) {
                issues.push(LayoutIssue {
                    kind: "overlap",
                    message: format!("nodes '{}' and '{}' overlap", leaves[i].id, leaves[j].id),
                });
            }
        }
    }

    issues
}

pub fn find_rect<'a>(rects: &'a [ComputedRect], id: &str) -> Option<&'a ComputedRect> {
    rects.iter().find(|r| r.id == id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use staticframe_core::palette;

    #[test]
    fn taffy_measures_text_and_passes_safe_area_in_both_aspects() {
        let mut text = TextEngine::new();
        for (w, h) in [(1920u32, 1080u32), (1080u32, 1920u32)] {
            let sa = SafeArea::for_dimensions(w, h);
            let mut fl = FlexLayout::new();
            let title = fl
                .new_text(
                    "title",
                    "C++ Is Not a Better C",
                    TextStyle::sans(if sa.is_wide() { 58.0 } else { 48.0 }, true, palette::TEXT),
                    Style::default(),
                )
                .unwrap();
            let card = fl
                .new_fixed(
                    "card",
                    sa.width().min(900.0),
                    240.0,
                    Style::default(),
                )
                .unwrap();
            let root = fl
                .new_column(
                    "root",
                    Style {
                        size: Size {
                            width: length(sa.width()),
                            height: length(sa.height()),
                        },
                        align_items: AlignItems::CENTER,
                        justify_content: JustifyContent::CENTER,
                        gap: Size {
                            width: length(0.0),
                            height: length(40.0),
                        },
                        ..Style::default()
                    },
                    &[title, card],
                )
                .unwrap();

            let rects = fl.compute_in_safe_area(root, &sa, &mut text).unwrap();
            let issues = validate_rects(&rects, &sa, "root");
            assert!(issues.is_empty(), "layout issues for {w}x{h}: {issues:?}");
        }
    }
}
