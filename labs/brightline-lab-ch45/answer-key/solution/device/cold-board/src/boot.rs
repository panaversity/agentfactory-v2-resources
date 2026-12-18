//! Task 4: the two slots and the bootloader's record. The board's folder holds slot-a.json and slot-b.json (the two
//! copies of the firmware) and boot.json: which slot runs, which is known good, which waits to be tried, and whether
//! the one running is on trial. Each file is written whole and renamed into place, so a power cut never leaves half.
//! The bootloader starts a waiting image on trial; it starts the good one again if the trial fails or the board
//! restarts before the new version marks itself good.
use crate::image::Image;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Boot {
    pub active: String,
    pub good: String,
    pub pending: Option<String>,
    pub trial: bool,
}

pub struct Board {
    pub dir: PathBuf,
    pub boot: Boot,
}

pub fn other(slot: &str) -> &'static str {
    if slot == "a" { "b" } else { "a" }
}

pub fn write_atomic(p: &Path, bytes: &[u8]) -> Result<(), String> {
    let tmp = p.with_extension("tmp");
    std::fs::write(&tmp, bytes).map_err(|e| format!("{}: {e}", tmp.display()))?;
    std::fs::rename(&tmp, p).map_err(|e| format!("{}: {e}", p.display()))
}

impl Board {
    pub fn open(dir: &Path) -> Result<Board, String> {
        let text = std::fs::read_to_string(dir.join("boot.json")).map_err(|e| format!("{}: {e} (flash the board first)", dir.join("boot.json").display()))?;
        let boot = serde_json::from_str(&text).map_err(|e| format!("boot.json: {e}"))?;
        Ok(Board { dir: dir.to_path_buf(), boot })
    }

    pub fn factory(dir: &Path, image: &Image) -> Result<Board, String> {
        std::fs::create_dir_all(dir).map_err(|e| format!("{}: {e}", dir.display()))?;
        write_atomic(&dir.join("slot-a.json"), &image.bytes)?;
        let _ = std::fs::remove_file(dir.join("slot-b.json"));
        let board = Board { dir: dir.to_path_buf(), boot: Boot { active: "a".into(), good: "a".into(), pending: None, trial: false } };
        board.save()?;
        Ok(board)
    }

    pub fn save(&self) -> Result<(), String> {
        write_atomic(&self.dir.join("boot.json"), (serde_json::to_string_pretty(&self.boot).unwrap() + "\n").as_bytes())
    }

    pub fn slot(&self, slot: &str) -> Result<Image, String> {
        Image::from_file(&self.dir.join(format!("slot-{slot}.json")))
    }

    pub fn version_in(&self, slot: &str) -> Option<String> {
        self.slot(slot).ok().map(|i| i.version)
    }

    /// Write an image into the slot that isn't running, and mark it to be tried at the next start.
    pub fn stage(&mut self, image: &Image) -> Result<String, String> {
        let slot = other(&self.boot.active).to_string();
        write_atomic(&self.dir.join(format!("slot-{slot}.json")), &image.bytes)?;
        self.boot.pending = Some(slot.clone());
        self.save()?;
        Ok(slot)
    }
}
