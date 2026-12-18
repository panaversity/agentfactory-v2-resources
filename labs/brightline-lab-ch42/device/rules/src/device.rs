//! Task 3: the stop latch, kept through a storage trait so a restart keeps it.
use crate::limits::Limits;
use crate::step::{Action, Event, State, step};

/// Where the latch is kept. The laptop board keeps it in a file; a chip keeps it in its own memory.
pub trait LatchStore {
    fn load(&mut self) -> Result<bool, String>;
    fn save(&mut self, latched: bool) -> Result<(), String>;
}

/// The rules plus the latch's storage. It does the one piece of I/O the rules can't: saving the latch.
pub struct Device<S: LatchStore> {
    limits: Limits,
    pub state: State,
    store: S,
}

impl<S: LatchStore> Device<S> {
    /// Start, or restart, the device. A saved latch brings it back stopped; a latch that can't be read does too, with a fault.
    pub fn start(limits: Limits, mut store: S, at: u32) -> (Device<S>, Vec<Action>) {
        let mut actions = Vec::new();
        let latched = match store.load() {
            Ok(v) => v,
            Err(e) => {
                actions.push(Action::Fault { reason: format!("could not read the stop latch ({e}): starting stopped") });
                true
            }
        };
        let state = State::start(&limits, latched, at);
        (Device { limits, state, store }, actions)
    }

    /// Apply one event. If the latch can't be saved, the stop stays set in memory and a fault is reported.
    pub fn handle(&mut self, event: &Event) -> Vec<Action> {
        let (next, actions) = step(&self.limits, &self.state, event);
        self.state = next;
        let mut out = Vec::with_capacity(actions.len());
        for action in actions {
            if let Action::SaveLatch { latched } = action {
                if let Err(e) = self.store.save(latched) {
                    out.push(Action::Fault {
                        reason: if latched {
                            format!("could not save the stop latch ({e}): staying stopped, but a restart may not remember it")
                        } else {
                            format!("could not save the reset ({e}): a restart will come back stopped")
                        },
                    });
                    continue;
                }
            }
            out.push(action);
        }
        out
    }

    /// Hand back the store, as a restart does.
    pub fn into_store(self) -> S {
        self.store
    }
}
