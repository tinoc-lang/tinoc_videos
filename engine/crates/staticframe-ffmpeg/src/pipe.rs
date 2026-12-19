//! Deadlock-free Rust → FFmpeg raw RGBA pipe.
//!
//! Spawns a dedicated background thread to drain FFmpeg's `stderr` into a bounded
//! 200-line ring buffer BEFORE writing the first frame to `stdin`, preventing the
//! classic OS pipe buffer deadlock (~64 KiB on Linux).

use anyhow::{anyhow, Result};
use std::io::{self, BufRead, BufReader, BufWriter, Write};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::thread::{self, JoinHandle};

pub struct FfmpegPipe {
    child: Child,
    stdin: Option<BufWriter<ChildStdin>>,
    stderr_thread: Option<JoinHandle<Vec<String>>>,
    frames_written: u64,
}

impl FfmpegPipe {
    pub fn spawn(args: &[String], frame_bytes: usize) -> Result<Self> {
        let mut child = Command::new("ffmpeg")
            .args(args)
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| anyhow!("failed to spawn ffmpeg: {e}"))?;

        let stdin_raw = child
            .stdin
            .take()
            .ok_or_else(|| anyhow!("missing ffmpeg stdin pipe"))?;
        let stderr_raw = child
            .stderr
            .take()
            .ok_or_else(|| anyhow!("missing ffmpeg stderr pipe"))?;

        let stderr_thread = thread::spawn(move || {
            let reader = BufReader::new(stderr_raw);
            let mut tail = Vec::with_capacity(200);
            for line in reader.lines().map_while(Result::ok) {
                if tail.len() == 200 {
                    tail.remove(0);
                }
                tail.push(line);
            }
            tail
        });

        let buf_cap = frame_bytes.clamp(64 * 1024, 8 * 1024 * 1024);
        Ok(Self {
            child,
            stdin: Some(BufWriter::with_capacity(buf_cap, stdin_raw)),
            stderr_thread: Some(stderr_thread),
            frames_written: 0,
        })
    }

    pub fn write_frame(&mut self, rgba: &[u8]) -> io::Result<()> {
        let w = self
            .stdin
            .as_mut()
            .ok_or_else(|| io::Error::new(io::ErrorKind::BrokenPipe, "ffmpeg pipe closed"))?;
        w.write_all(rgba)?;
        self.frames_written += 1;
        Ok(())
    }

    pub fn frames_written(&self) -> u64 {
        self.frames_written
    }

    /// Flush & drop `stdin` BEFORE `child.wait()` so FFmpeg receives EOF and finishes muxing.
    pub fn finish(mut self) -> Result<()> {
        if let Some(mut w) = self.stdin.take() {
            if let Err(e) = w.flush() {
                let _ = self.child.kill();
                let _ = self.child.wait();
                let log = self
                    .stderr_thread
                    .take()
                    .and_then(|t| t.join().ok())
                    .unwrap_or_default()
                    .join("\n");
                return Err(anyhow!("ffmpeg stdin flush failed: {e}\n{log}"));
            }
            drop(w);
        }

        let status = self
            .child
            .wait()
            .map_err(|e| anyhow!("ffmpeg wait failed: {e}"))?;
        let tail = self
            .stderr_thread
            .take()
            .and_then(|t| t.join().ok())
            .unwrap_or_default();

        if !status.success() {
            return Err(anyhow!(
                "ffmpeg exited with {status}\n--- stderr tail ---\n{}",
                tail.join("\n")
            ));
        }
        Ok(())
    }
}
