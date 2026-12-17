//! Lets an ONNX model that was saved for one input at a time take several.
//!
//! The light model's files fix the first size of every input to 1. This
//! rewrites that size to a name, so ONNX Runtime takes any number, and leaves
//! out the sizes it worked out inside the graph, which it works out again.
//! Everything else is copied byte for byte.

// Field numbers from onnx.proto.
const MODEL_GRAPH: u64 = 7;
const GRAPH_INPUT: u64 = 11;
const GRAPH_OUTPUT: u64 = 12;
const GRAPH_VALUE_INFO: u64 = 13;
const VALUE_TYPE: u64 = 2;
const TYPE_TENSOR: u64 = 1;
const TENSOR_SHAPE: u64 = 2;
const SHAPE_DIM: u64 = 1;
const DIM_VALUE: u64 = 1;
const DIM_PARAM: u64 = 2;

const VARINT: u64 = 0;
const FIXED64: u64 = 1;
const LEN: u64 = 2;
const FIXED32: u64 = 5;

/// Writes a new version of a message.
type Change<'a> = &'a mut dyn FnMut(&[u8]) -> Result<Vec<u8>, String>;
/// Writes a new version of one field and answers true, or answers false to copy it.
type FieldChange<'a> = &'a mut dyn FnMut(u64, &[u8], &mut Vec<u8>) -> Result<bool, String>;

/// The name given to the first size.
const BATCH: &str = "batch";

/// `model`, taking any number of inputs at once.
pub fn allow_batches(model: &[u8]) -> Result<Vec<u8>, String> {
    let mut changed = 0;
    let out = rewrite(model, &mut |field, body, out| match field {
        MODEL_GRAPH => {
            let graph = rewrite(body, &mut |field, body, out| match field {
                GRAPH_VALUE_INFO => Ok(true),
                GRAPH_INPUT | GRAPH_OUTPUT => {
                    let value = loosen_value(body, &mut changed)?;
                    put_len(out, field, &value);
                    Ok(true)
                }
                _ => Ok(false),
            })?;
            put_len(out, field, &graph);
            Ok(true)
        }
        _ => Ok(false),
    })?;
    if changed == 0 {
        return Err("the model has no inputs to change".into());
    }
    Ok(out)
}

fn loosen_value(value: &[u8], changed: &mut usize) -> Result<Vec<u8>, String> {
    nested(
        value,
        &[VALUE_TYPE, TYPE_TENSOR, TENSOR_SHAPE],
        &mut |shape| {
            let mut first = true;
            rewrite(shape, &mut |field, body, out| {
                if field != SHAPE_DIM || !std::mem::take(&mut first) {
                    return Ok(false);
                }
                if dim_value(body)? == Some(1) {
                    let mut dim = Vec::new();
                    put_len(&mut dim, DIM_PARAM, BATCH.as_bytes());
                    put_len(out, field, &dim);
                    *changed += 1;
                    return Ok(true);
                }
                Ok(false)
            })
        },
    )
}

/// Rewrites the message found by following `path`, one length-delimited
/// field after another, and copies the rest.
fn nested(message: &[u8], path: &[u64], change: Change) -> Result<Vec<u8>, String> {
    let Some((&first, rest)) = path.split_first() else {
        return change(message);
    };
    rewrite(message, &mut |field, body, out| {
        if field != first {
            return Ok(false);
        }
        let inner = nested(body, rest, change)?;
        put_len(out, field, &inner);
        Ok(true)
    })
}

fn dim_value(dim: &[u8]) -> Result<Option<u64>, String> {
    let mut at = 0;
    let mut value = None;
    while at < dim.len() {
        let key = varint(dim, &mut at)?;
        let (field, kind) = (key >> 3, key & 7);
        if field == DIM_VALUE && kind == VARINT {
            value = Some(varint(dim, &mut at)?);
        } else {
            skip(dim, &mut at, kind)?;
        }
    }
    Ok(value)
}

/// Walks the fields of `message`. For each length-delimited field, `change`
/// may write its own version and answer true; every other field is copied.
fn rewrite(message: &[u8], change: FieldChange) -> Result<Vec<u8>, String> {
    let mut out = Vec::with_capacity(message.len());
    let mut at = 0;
    while at < message.len() {
        let start = at;
        let key = varint(message, &mut at)?;
        let (field, kind) = (key >> 3, key & 7);
        if kind == LEN {
            let length = usize::try_from(varint(message, &mut at)?).map_err(|e| e.to_string())?;
            let end = at.checked_add(length).filter(|end| *end <= message.len());
            let end = end.ok_or("the model file is cut short")?;
            let body = &message[at..end];
            at = end;
            if change(field, body, &mut out)? {
                continue;
            }
        } else {
            skip(message, &mut at, kind)?;
        }
        out.extend_from_slice(&message[start..at]);
    }
    Ok(out)
}

fn skip(message: &[u8], at: &mut usize, kind: u64) -> Result<(), String> {
    let size = match kind {
        VARINT => {
            varint(message, at)?;
            return Ok(());
        }
        FIXED64 => 8,
        FIXED32 => 4,
        LEN => usize::try_from(varint(message, at)?).map_err(|e| e.to_string())?,
        _ => return Err("the model file is not ONNX".into()),
    };
    *at = at
        .checked_add(size)
        .filter(|end| *end <= message.len())
        .ok_or("the model file is cut short")?;
    Ok(())
}

fn varint(message: &[u8], at: &mut usize) -> Result<u64, String> {
    let mut value = 0u64;
    for shift in (0..64).step_by(7) {
        let byte = *message.get(*at).ok_or("the model file is cut short")?;
        *at += 1;
        value |= u64::from(byte & 0x7f) << shift;
        if byte < 0x80 {
            return Ok(value);
        }
    }
    Err("the model file is not ONNX".into())
}

fn put_varint(out: &mut Vec<u8>, mut value: u64) {
    while value >= 0x80 {
        out.push((value as u8) | 0x80);
        value >>= 7;
    }
    out.push(value as u8);
}

fn put_len(out: &mut Vec<u8>, field: u64, body: &[u8]) {
    put_varint(out, field << 3 | LEN);
    put_varint(out, body.len() as u64);
    out.extend_from_slice(body);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dim(value: Option<u64>) -> Vec<u8> {
        let mut dim = Vec::new();
        match value {
            Some(value) => {
                put_varint(&mut dim, DIM_VALUE << 3 | VARINT);
                put_varint(&mut dim, value);
            }
            None => put_len(&mut dim, DIM_PARAM, b"T"),
        }
        dim
    }

    fn value(name: &str, dims: &[Option<u64>]) -> Vec<u8> {
        let mut shape = Vec::new();
        for d in dims {
            put_len(&mut shape, SHAPE_DIM, &dim(*d));
        }
        let mut tensor = Vec::new();
        put_varint(&mut tensor, 1 << 3 | VARINT); // elem_type
        put_varint(&mut tensor, 1);
        put_len(&mut tensor, TENSOR_SHAPE, &shape);
        let mut kind = Vec::new();
        put_len(&mut kind, TYPE_TENSOR, &tensor);
        let mut value = Vec::new();
        put_len(&mut value, 1, name.as_bytes());
        put_len(&mut value, VALUE_TYPE, &kind);
        value
    }

    fn model(inputs: &[Vec<u8>], inner: &[Vec<u8>]) -> Vec<u8> {
        let mut graph = Vec::new();
        put_len(&mut graph, 5, &[9; 300]); // weights
        for input in inputs {
            put_len(&mut graph, GRAPH_INPUT, input);
        }
        for value in inner {
            put_len(&mut graph, GRAPH_VALUE_INFO, value);
        }
        let mut model = Vec::new();
        put_varint(&mut model, 1 << 3 | VARINT); // ir_version
        put_varint(&mut model, 8);
        put_len(&mut model, MODEL_GRAPH, &graph);
        model
    }

    #[test]
    fn names_the_first_size_of_each_input_and_drops_inner_sizes() {
        let before = model(
            &[
                value("x", &[Some(1), Some(144), None]),
                value("t", &[Some(1)]),
            ],
            &[value("inner", &[Some(1), Some(7)])],
        );
        let after = allow_batches(&before).unwrap();
        let named = |dims: &[Option<u64>]| -> Vec<u8> {
            let mut shape = Vec::new();
            let mut d = Vec::new();
            put_len(&mut d, DIM_PARAM, BATCH.as_bytes());
            put_len(&mut shape, SHAPE_DIM, &d);
            for x in dims {
                put_len(&mut shape, SHAPE_DIM, &dim(*x));
            }
            shape
        };
        let want_x = named(&[Some(144), None]);
        let want_t = named(&[]);
        // Each input's shape shows up whole in the result.
        assert!(after.windows(want_x.len()).any(|w| w == want_x.as_slice()));
        assert!(after.windows(want_t.len()).any(|w| w == want_t.as_slice()));
        // The weights are kept and the inner sizes are gone.
        assert!(after.windows(300).any(|w| w == [9; 300]));
        assert!(!after.windows(5).any(|w| w == b"inner"));
        // What comes out reads as a model again, with nothing left to change.
        assert_eq!(
            allow_batches(&after),
            Err("the model has no inputs to change".into())
        );
    }

    #[test]
    fn leaves_other_sizes_alone() {
        let before = model(&[value("x", &[Some(2), Some(1)])], &[]);
        assert!(allow_batches(&before).is_err());
    }

    #[test]
    fn refuses_a_file_that_is_cut_short() {
        let before = model(&[value("x", &[Some(1)])], &[]);
        assert!(allow_batches(&before[..before.len() - 3]).is_err());
    }
}
