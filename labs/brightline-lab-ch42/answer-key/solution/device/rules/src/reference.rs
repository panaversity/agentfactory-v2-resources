//! Lab 42, Task 4: the limits, read from the reference file (device/cold-room.reference.yaml).
//! The reference file is generated from device/cold-room.yaml, so the two can't disagree; the device and the twin
//! both read this one. The same checks as `Limits::from_yaml` run on the result, so a bad file refuses to start.
use crate::limits::{CompressorLimits, DoorAlarm, Limits, Outputs, Range, Readings, StockAtRisk};
use serde_yaml_ng::Value;
use std::collections::BTreeMap;

const KNOWN: [&str; 9] = [
    "target_range_c", "compressor_off_only_at_or_below_c", "compressor_full_above_c", "compressor_release_below_c",
    "door_alarm_after_s", "door_alarm_every_s", "door_buzzer_max_s", "stock_at_risk_above_c", "stock_at_risk_for_s",
];

fn no(what: &str) -> String {
    format!("refusing to start: the reference file has no {what}")
}

impl Limits {
    /// Load the limits from the reference file's text. Refuses a missing or unknown limit, and two that disagree.
    pub fn from_reference_yaml(text: &str) -> Result<Limits, String> {
        let doc: Value = serde_yaml_ng::from_str(text).map_err(|e| format!("refusing to start: the reference file does not load: {e}"))?;
        let mut limits: BTreeMap<String, Value> = BTreeMap::new();
        for item in doc["limits"].as_sequence().ok_or_else(|| no("limits list"))? {
            for (k, v) in item.as_mapping().ok_or("refusing to start: each limit is one `name: value`")? {
                let k = k.as_str().ok_or("refusing to start: a limit's name is not text")?.to_string();
                if !KNOWN.contains(&k.as_str()) {
                    return Err(format!("refusing to start: the reference file has a limit the rules don't know: {k}"));
                }
                limits.insert(k, v.clone());
            }
        }
        let num = |k: &str| limits.get(k).and_then(Value::as_f64).ok_or_else(|| no(&format!("limit {k}")));
        let secs = |k: &str| limits.get(k).and_then(Value::as_u64).map(|x| x as u32).ok_or_else(|| no(&format!("limit {k}")));
        let range = limits.get("target_range_c").and_then(Value::as_sequence).ok_or_else(|| no("limit target_range_c"))?;
        let (min_c, max_c) = match range.as_slice() {
            [a, b] => (a.as_f64().ok_or_else(|| no("low end of target_range_c"))?, b.as_f64().ok_or_else(|| no("high end of target_range_c"))?),
            _ => return Err("refusing to start: target_range_c is [low, high]".into()),
        };
        let t = &doc["measures"]["temp_c"];
        let possible = t["possible"].as_sequence().ok_or_else(|| no("measures.temp_c.possible"))?;
        let p = |i: usize| possible.get(i).and_then(Value::as_f64).ok_or_else(|| no("measures.temp_c.possible: [low, high]"));
        let field = |v: &Value, what: &str| v.as_u64().map(|x| x as u32).ok_or_else(|| no(what));
        let outputs = |k: &str| serde_yaml_ng::from_value::<Outputs>(doc[k].clone()).map_err(|e| format!("refusing to start: {k}: {e}"));
        let l = Limits {
            target_range: Range { min_c, max_c },
            compressor: CompressorLimits {
                full_above_c: num("compressor_full_above_c")?,
                release_below_c: num("compressor_release_below_c")?,
                no_off_above_c: num("compressor_off_only_at_or_below_c")?,
            },
            door_alarm: DoorAlarm { after_s: secs("door_alarm_after_s")?, every_s: secs("door_alarm_every_s")?, buzzer_max_s: secs("door_buzzer_max_s")? },
            stock_at_risk: StockAtRisk { above_c: num("stock_at_risk_above_c")?, for_s: secs("stock_at_risk_for_s")? },
            readings: Readings {
                every_s: field(&t["every_s"], "measures.temp_c.every_s")?,
                stale_after_s: field(&t["stale_after_s"], "measures.temp_c.stale_after_s")?,
                plausible_min_c: p(0)?,
                plausible_max_c: p(1)?,
            },
            safe_state: outputs("safe_state")?,
            stop_state: outputs("stop_state")?,
            describe: None,
        };
        l.check()?;
        Ok(l)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const SOURCE: &str = include_str!("../../cold-room.yaml");
    const REFERENCE: &str = include_str!("../../cold-room.reference.yaml");

    #[test]
    fn the_reference_file_and_cold_room_yaml_hold_the_same_limits() {
        let mut a = Limits::from_yaml(SOURCE).unwrap();
        a.describe = None;
        assert_eq!(Limits::from_reference_yaml(REFERENCE).unwrap(), a);
    }

    #[test]
    fn a_changed_limit_changes_the_refusal() {
        let l = Limits::from_reference_yaml(&REFERENCE.replace("compressor_off_only_at_or_below_c: 5.0", "compressor_off_only_at_or_below_c: 4.5")).unwrap();
        assert_eq!(l.compressor.no_off_above_c, 4.5);
    }

    #[test]
    fn a_missing_or_unknown_limit_refuses_to_start() {
        assert!(Limits::from_reference_yaml(&REFERENCE.replace("  - door_buzzer_max_s: 10\n", "")).is_err());
        assert!(Limits::from_reference_yaml(&REFERENCE.replace("door_buzzer_max_s", "door_buzzer_max")).is_err());
    }

    #[test]
    fn two_limits_that_disagree_refuse_to_start() {
        let e = Limits::from_reference_yaml(&REFERENCE.replace("compressor_release_below_c: 4.0", "compressor_release_below_c: 5.5")).unwrap_err();
        assert!(e.contains("5.5") && e.contains("5.0"), "{e}");
    }
}
