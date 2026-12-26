//! Gifts are free for now. Ids must match mobile/gifts.ts. Test alone: rustc --test src/gifts.rs
pub fn price(id: u64) -> Option<u64> {
    (id < 40).then_some(0)
}

/// Timer and trophy points while gifts are free: Basic 10, Classic 100, Premium 1000.
pub fn points(id: u64) -> u64 {
    const TAB: &[u8; 40] = b"2222212211221121112210101100110001000010";
    TAB.get(id as usize).map_or(0, |t| [10, 100, 1000][(t - b'0') as usize])
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn prices() {
        assert_eq!(price(0), Some(0));
        assert_eq!(price(39), Some(0));
        assert_eq!(price(40), None);
    }
}
