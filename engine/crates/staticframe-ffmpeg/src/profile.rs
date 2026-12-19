//! Verified dark-canvas (`#16161A`) FFmpeg encoding profiles.

use std::path::Path;

mod clap_free {
    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub enum ProfileKind {
        Draft,
        Youtube1080,
        Master10Bit,
    }
}

pub use clap_free::ProfileKind as EncodeProfile;

impl EncodeProfile {
    pub fn parse(s: &str) -> anyhow::Result<Self> {
        match s.to_ascii_lowercase().as_str() {
            "draft" => Ok(Self::Draft),
            "youtube" | "youtube_1080" | "yt" => Ok(Self::Youtube1080),
            "master" | "master_10bit" | "hevc" => Ok(Self::Master10Bit),
            other => anyhow::bail!(
                "unknown profile '{other}' (expected: draft, youtube, or master)"
            ),
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Self::Draft => "draft",
            Self::Youtube1080 => "youtube_1080",
            Self::Master10Bit => "master_10bit",
        }
    }

    pub fn is_10bit(self) -> bool {
        matches!(self, Self::Master10Bit)
    }

    /// Build the exact FFmpeg command-line arguments reading raw RGBA from `pipe:0`.
    pub fn build_ffmpeg_args(
        self,
        width: u32,
        height: u32,
        fps: u32,
        audio_path: Option<&Path>,
        output_path: &Path,
    ) -> Vec<String> {
        let mut args: Vec<String> = vec![
            "-y".into(),
            "-f".into(),
            "rawvideo".into(),
            "-pix_fmt".into(),
            "rgba".into(),
            "-s".into(),
            format!("{width}x{height}"),
            "-r".into(),
            fps.to_string(),
            "-i".into(),
            "pipe:0".into(),
        ];

        if let Some(audio) = audio_path {
            args.extend(["-i".into(), audio.to_string_lossy().into_owned()]);
        }

        let gop = (fps / 2).max(15).to_string();

        match self {
            Self::Draft => {
                args.extend([
                    "-vf".into(),
                    "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv".into(),
                    "-c:v".into(),
                    "libx264".into(),
                    "-preset".into(),
                    "veryfast".into(),
                    "-crf".into(),
                    "22".into(),
                    "-pix_fmt".into(),
                    "yuv420p".into(),
                    "-color_primaries".into(),
                    "bt709".into(),
                    "-color_trc".into(),
                    "bt709".into(),
                    "-colorspace".into(),
                    "bt709".into(),
                    "-color_range".into(),
                    "tv".into(),
                    "-x264-params".into(),
                    "colorprim=bt709:transfer=bt709:colormatrix=bt709:fullrange=off".into(),
                    "-bsf:v".into(),
                    "h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0:chroma_sample_loc_type=0".into(),
                ]);
                if audio_path.is_some() {
                    args.extend([
                        "-map".into(),
                        "0:v:0".into(),
                        "-map".into(),
                        "1:a:0".into(),
                        "-c:a".into(),
                        "aac".into(),
                        "-ar".into(),
                        "48000".into(),
                        "-b:a".into(),
                        "128k".into(),
                        "-shortest".into(),
                    ]);
                }
            }
            Self::Youtube1080 => {
                args.extend([
                    "-sws_dither".into(),
                    "ed".into(),
                    "-vf".into(),
                    "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv".into(),
                    "-c:v".into(),
                    "libx264".into(),
                    "-profile:v".into(),
                    "high".into(),
                    "-preset".into(),
                    "slow".into(),
                    "-crf".into(),
                    "16".into(),
                    "-bf".into(),
                    "2".into(),
                    "-g".into(),
                    gop.clone(),
                    "-keyint_min".into(),
                    gop,
                    "-sc_threshold".into(),
                    "0".into(),
                    "-pix_fmt".into(),
                    "yuv420p".into(),
                    "-color_primaries".into(),
                    "bt709".into(),
                    "-color_trc".into(),
                    "bt709".into(),
                    "-colorspace".into(),
                    "bt709".into(),
                    "-color_range".into(),
                    "tv".into(),
                    "-x264-params".into(),
                    "aq-mode=3:no-fast-pskip=1:open-gop=0:colorprim=bt709:transfer=bt709:colormatrix=bt709:fullrange=off".into(),
                    "-bsf:v".into(),
                    "h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0:chroma_sample_loc_type=0".into(),
                ]);
                if audio_path.is_some() {
                    args.extend([
                        "-map".into(),
                        "0:v:0".into(),
                        "-map".into(),
                        "1:a:0".into(),
                        "-c:a".into(),
                        "aac".into(),
                        "-ar".into(),
                        "48000".into(),
                        "-b:a".into(),
                        "192k".into(),
                        "-shortest".into(),
                    ]);
                }
            }
            Self::Master10Bit => {
                args.extend([
                    "-sws_dither".into(),
                    "ed".into(),
                    "-vf".into(),
                    "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv10le".into(),
                    "-c:v".into(),
                    "libx265".into(),
                    "-preset".into(),
                    "slow".into(),
                    "-crf".into(),
                    "18".into(),
                    "-pix_fmt".into(),
                    "yuv420p10le".into(),
                    "-color_primaries".into(),
                    "bt709".into(),
                    "-color_trc".into(),
                    "bt709".into(),
                    "-colorspace".into(),
                    "bt709".into(),
                    "-color_range".into(),
                    "tv".into(),
                    "-x265-params".into(),
                    format!("aq-mode=3:keyint={gop}:min-keyint={gop}:open-gop=0:colorprim=bt709:transfer=bt709:colormatrix=bt709:range=limited"),
                    "-tag:v".into(),
                    "hvc1".into(),
                ]);
                if audio_path.is_some() {
                    args.extend([
                        "-map".into(),
                        "0:v:0".into(),
                        "-map".into(),
                        "1:a:0".into(),
                        "-c:a".into(),
                        "aac".into(),
                        "-ar".into(),
                        "48000".into(),
                        "-b:a".into(),
                        "384k".into(),
                        "-shortest".into(),
                    ]);
                }
            }
        }

        args.extend([
            "-movflags".into(),
            "+faststart".into(),
            output_path.to_string_lossy().into_owned(),
        ]);
        args
    }
}
