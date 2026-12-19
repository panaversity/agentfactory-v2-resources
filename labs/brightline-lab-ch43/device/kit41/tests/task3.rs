// Lab 41, Task 3: the latched stop. The lab ships this test; do not change it.
mod common;
use common::*;
use rules::{Action, Device, Event, LatchStore, Part, Setting};

/// A store the kit controls: memory that survives a "restart", and a switch to make saving fail.
struct KitStore { latched: Option<bool>, fail_save: bool }
impl LatchStore for KitStore {
    fn load(&mut self) -> Result<bool, String> { Ok(self.latched.unwrap_or(false)) }
    fn save(&mut self, latched: bool) -> Result<(), String> {
        if self.fail_save { return Err("kit: storage is full".into()) }
        self.latched = Some(latched);
        Ok(())
    }
}

fn stopped(d: &Device<KitStore>) -> bool {
    d.state.latched && d.state.fan.commanded == Setting::Off && d.state.buzzer.commanded == Setting::Off
}

#[test]
fn the_stop_latches_and_survives_a_restart() {
    let l = limits();
    let (mut d, _) = Device::start(l.clone(), KitStore { latched: None, fail_save: false }, 0);
    d.handle(&reading(0, 3.4));
    d.handle(&Event::StopButton { at: 10 });
    assert!(stopped(&d), "stop state: fan and buzzer off");
    assert_ne!(d.state.compressor.commanded, Setting::Off, "the compressor keeps cooling through the stop");
    let store = d.into_store();
    assert_eq!(store.latched, Some(true), "the latch was saved through the store");
    // Restart: a new device on the same store comes back stopped.
    let (mut d, _) = Device::start(l.clone(), store, 20);
    assert!(stopped(&d), "after a restart the device comes back stopped");
    let a = d.handle(&command(21, "fan-on", Part::Fan, Setting::On));
    let reason = refusal(&a, "fan-on").expect("a command to start the fan is refused");
    assert!(reason.contains("stop latched"), "with the reason: {reason}");
    // The compressor still cools, and still runs at full above 5.0 °C.
    let a = d.handle(&reading(60, 5.1));
    assert_eq!(sets(&a, Part::Compressor), vec![Setting::Full], "rule 1 still runs during the stop");
}

#[test]
fn only_a_named_person_on_site_resets_it() {
    let l = limits();
    let (mut d, _) = Device::start(l, KitStore { latched: Some(true), fail_save: false }, 0);
    d.handle(&Event::Reset { at: 1, on_site: false, by: "kamran".into() });
    assert!(d.state.latched, "a reset that is not on site is refused");
    d.handle(&Event::Reset { at: 2, on_site: true, by: "".into() });
    assert!(d.state.latched, "a reset by nobody is refused");
    d.handle(&Event::Reset { at: 3, on_site: true, by: "kamran".into() });
    assert!(!d.state.latched, "Kamran, on site, resets it");
    assert_eq!(d.into_store().latched, Some(false), "and the cleared latch is saved");
}

#[test]
fn a_failed_save_stays_stopped_and_reports_a_fault() {
    let l = limits();
    let (mut d, _) = Device::start(l, KitStore { latched: None, fail_save: true }, 0);
    let a = d.handle(&Event::StopButton { at: 5 });
    assert!(stopped(&d), "the stop stays set in memory");
    assert!(a.iter().any(|x| matches!(x, Action::Fault { .. })), "and a fault is reported: {a:?}");
}
