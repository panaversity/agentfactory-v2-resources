//! The simulated board's memory. Do not change this file: it is the simulation's stand-in for the chip's heap.
//! The board starts with what its image leaves free, and each thing it holds takes some of it: a reading kept while
//! the link is down, a command id remembered so a replay is refused, an alarm while it sounds.
use crate::image::Image;

pub const PER_KEPT_READING: u64 = 160;
pub const PER_COMMAND_ID: u64 = 96;
pub const PER_SOUNDING_ALARM: u64 = 2048;
/// The space kept for each copy of the firmware: 1.6 MB.
pub const SLOT_BYTES: u64 = 1_600_000;

pub fn free_bytes(image: &Image, kept_readings: usize, command_ids: usize, alarm_sounding: bool) -> u64 {
    let held = kept_readings as u64 * PER_KEPT_READING + command_ids as u64 * PER_COMMAND_ID + if alarm_sounding { PER_SOUNDING_ALARM } else { 0 };
    image.free_at_start_bytes.saturating_sub(held)
}
