//! The stop latch in a file in the board's folder, standing in for the chip's own memory (as on the laptop board).
use rules::LatchStore;
use std::path::PathBuf;

pub struct FileLatch {
    pub path: PathBuf,
}

impl LatchStore for FileLatch {
    fn load(&mut self) -> Result<bool, String> {
        match std::fs::read_to_string(&self.path) {
            Ok(text) => match text.trim() {
                "latched" => Ok(true),
                "clear" => Ok(false),
                other => Err(format!("{} holds {other:?}, not \"latched\" or \"clear\"", self.path.display())),
            },
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(false),
            Err(e) => Err(format!("{}: {e}", self.path.display())),
        }
    }

    /// Write to a temporary file, then rename it over the latch, so a power cut never leaves half a file.
    fn save(&mut self, latched: bool) -> Result<(), String> {
        let tmp = self.path.with_extension("tmp");
        std::fs::write(&tmp, if latched { "latched\n" } else { "clear\n" }).map_err(|e| format!("{}: {e}", tmp.display()))?;
        std::fs::rename(&tmp, &self.path).map_err(|e| format!("{}: {e}", self.path.display()))
    }
}
