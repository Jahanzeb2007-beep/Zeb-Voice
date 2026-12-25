//! Gift prices. Must match mobile/gifts.ts. Test alone: rustc --test src/gifts.rs
pub fn price(id: u64) -> Option<u64> {
    let step = [100u64, 2_000, 100_000, 5_000];
    match id {
        0..=499 => Some(step[(id / 125) as usize] * (id % 125 + 1)),
        500 => Some(100_000_000),
        501 => Some(500_000_000),
        502 => Some(2_000_000_000),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn prices() {
        assert_eq!(price(0), Some(100));
        assert_eq!(price(250), Some(100_000));
        assert_eq!(price(502), Some(2_000_000_000));
        assert_eq!(price(503), None);
    }
}
