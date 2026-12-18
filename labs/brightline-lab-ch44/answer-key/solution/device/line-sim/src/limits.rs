//! Lab 44, Task 1: each device's limits, read from its own reference file (device/line-sim/conveyor.reference.yaml
//! and arm.reference.yaml), in the shape of 42.5's. The firmware holds no number of its own.
use serde_yaml_ng::Value;

#[derive(Clone, Debug, PartialEq)]
pub struct ConveyorLimits {
    /// One block moves into position at the arm every this many milliseconds while the conveyor runs.
    pub index_every_ms: u32,
    /// How many blocks the belt holds before the arm.
    pub blocks_before_arm: u32,
    /// How long a start spends checking that every device is ready before the line runs.
    pub ready_check_ms: u32,
}

#[derive(Clone, Debug, PartialEq)]
pub struct ArmLimits {
    /// The arm stops itself when its position sensor hasn't changed for this long while it runs.
    pub sensor_stuck_after_ms: u32,
    /// Blocks in one carton.
    pub blocks_per_carton: u32,
}

#[derive(Clone, Debug, PartialEq)]
pub struct LineLimits {
    pub conveyor: ConveyorLimits,
    pub arm: ArmLimits,
}

/// One limit from a reference file's `limits:` list, which must be there and be a whole number above zero.
fn limit(doc: &Value, file: &str, name: &str) -> Result<u32, String> {
    let list = doc.get("limits").and_then(Value::as_sequence).ok_or_else(|| format!("{file}: no limits list"))?;
    let v = list.iter().find_map(|l| l.get(name)).ok_or_else(|| format!("{file}: no {name}: the device will not start without it"))?;
    match v.as_u64().and_then(|n| u32::try_from(n).ok()) {
        Some(n) if n > 0 => Ok(n),
        _ => Err(format!("{file}: {name} must be a whole number above 0, not {v:?}")),
    }
}

fn device(doc: &Value, file: &str, want: &str) -> Result<(), String> {
    match doc.get("device").and_then(Value::as_str) {
        Some(d) if d == want => Ok(()),
        other => Err(format!("{file}: device is {other:?}, not {want}")),
    }
}

impl LineLimits {
    /// Read both reference files. A missing or bad limit refuses to start, as the cold room's limits do (Lab 41).
    pub fn from_reference(conveyor_yaml: &str, arm_yaml: &str) -> Result<LineLimits, String> {
        let c: Value = serde_yaml_ng::from_str(conveyor_yaml).map_err(|e| format!("conveyor.reference.yaml: {e}"))?;
        let a: Value = serde_yaml_ng::from_str(arm_yaml).map_err(|e| format!("arm.reference.yaml: {e}"))?;
        device(&c, "conveyor.reference.yaml", "conveyor-1")?;
        device(&a, "arm.reference.yaml", "arm-1")?;
        Ok(LineLimits {
            conveyor: ConveyorLimits {
                index_every_ms: limit(&c, "conveyor.reference.yaml", "index_every_ms")?,
                blocks_before_arm: limit(&c, "conveyor.reference.yaml", "blocks_before_arm")?,
                ready_check_ms: limit(&c, "conveyor.reference.yaml", "ready_check_ms")?,
            },
            arm: ArmLimits {
                sensor_stuck_after_ms: limit(&a, "arm.reference.yaml", "sensor_stuck_after_ms")?,
                blocks_per_carton: limit(&a, "arm.reference.yaml", "blocks_per_carton")?,
            },
        })
    }
}
