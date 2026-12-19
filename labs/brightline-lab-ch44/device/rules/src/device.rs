//! Task 3: the stop latch, kept through a storage trait so a restart keeps it.
//! Lab 43: the device's resume list, and the random values of the resumes it has used, so none is used twice.
use crate::limits::Limits;
use crate::resume::ResumeList;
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
    resume_list: ResumeList,
    used: Vec<String>,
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
        (Device { limits, state, store, resume_list: ResumeList::empty(""), used: Vec::new() }, actions)
    }

    /// Lab 43: the device's own resume list. Until it is given one, every resume is refused.
    pub fn set_resume_list(&mut self, list: ResumeList) {
        self.resume_list = list;
    }

    /// Apply one event. If the latch can't be saved, the stop stays set in memory and a fault is reported.
    /// A resume is checked here, against the device's own list, before the rules see it.
    pub fn handle(&mut self, event: &Event) -> Vec<Action> {
        let checked;
        let event = match event {
            Event::Resume { at, by, payload, signature } => match self.resume_list.check(*at, by, payload, signature, &self.used) {
                Ok((person, nonce)) => {
                    self.used.push(nonce);
                    checked = Event::SignedResume { at: *at, by: person };
                    &checked
                }
                Err(reason) => return vec![Action::Refuse { id: "resume".into(), reason }],
            },
            other => other,
        };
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
