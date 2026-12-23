//! Rests between the sentences of an export. An iPhone closes an app that
//! keeps the processor busy in the background, so there the export thread sets
//! a `rest` of its own; reading aloud, on other threads, never rests.

use std::cell::{Cell, RefCell};
use std::time::{Duration, Instant};

type Rest = Box<dyn Fn()>;

thread_local! {
    static REST: RefCell<Option<Rest>> = const { RefCell::new(None) };
    static RESTED: Cell<Duration> = const { Cell::new(Duration::ZERO) };
}

/// `rest` is called on this thread between two sentences, and returns when
/// the next one may start.
pub fn on_this_thread(rest: impl Fn() + 'static) {
    REST.with(|slot| *slot.borrow_mut() = Some(Box::new(rest)));
}

pub(crate) fn between_sentences() {
    REST.with(|slot| {
        if let Some(rest) = &*slot.borrow() {
            let start = Instant::now();
            rest();
            RESTED.set(RESTED.get() + start.elapsed());
        }
    });
}

/// The time rested since the last call, which says nothing of a model's speed.
pub(crate) fn take_rested() -> Duration {
    RESTED.replace(Duration::ZERO)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rests_only_on_its_own_thread() {
        on_this_thread(|| std::thread::sleep(Duration::from_millis(30)));
        between_sentences();
        assert!(take_rested() >= Duration::from_millis(30));
        assert_eq!(take_rested(), Duration::ZERO);
        let other = std::thread::spawn(|| {
            between_sentences();
            take_rested()
        });
        assert_eq!(other.join().unwrap(), Duration::ZERO);
    }
}
