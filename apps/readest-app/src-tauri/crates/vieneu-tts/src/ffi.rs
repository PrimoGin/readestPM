//! The part of audio.cpp's C ABI (include/audiocpp.h, 0.7) that a synthesis
//! needs. The library is opened at run time, so a phone whose CPU cannot run
//! it only loses the offline voices, not the app.

use std::ffi::{c_char, c_int, CStr, OsStr};

use libloading::Library;

macro_rules! opaque {
    ($($name:ident),*) => { $( #[repr(C)] pub struct $name { _private: [u8; 0] } )* };
}
opaque!(Registry, Model, Session, Options, Request, Output);

pub type Status = c_int;
pub const OK: Status = 0;
const ABI_MAJOR: u32 = 0;
const ABI_MIN_MINOR: u32 = 2;

#[repr(C)]
pub struct ModelConfig {
    pub family_hint: *const c_char,
    pub config_id: *const c_char,
    pub weight_id: *const c_char,
    pub model_spec_override: *const c_char,
}

#[repr(C)]
pub struct BackendConfig {
    pub backend: *const c_char,
    pub device: c_int,
    pub threads: c_int,
}

macro_rules! api {
    ($($field:ident: $symbol:literal = fn($($arg:ty),*) $(-> $ret:ty)?;)*) => {
        pub struct Api {
            $(pub $field: unsafe extern "C" fn($($arg),*) $(-> $ret)?,)*
            // Keeps the function pointers above valid.
            _library: Library,
        }
        impl Api {
            /// # Safety
            /// `path` must name an audio.cpp library: loading one runs its code.
            pub unsafe fn load(path: &OsStr) -> Result<Self, String> {
                let library = Library::new(path).map_err(|e| e.to_string())?;
                $(let $field = *library.get(concat!($symbol, "\0").as_bytes())
                    .map_err(|e| e.to_string())?;)*
                let api = Self { $($field,)* _library: library };
                let version = (api.abi_version)();
                if version >> 16 != ABI_MAJOR || (version >> 8) & 0xff < ABI_MIN_MINOR {
                    return Err(format!("unsupported audio.cpp ABI {version:#x}"));
                }
                Ok(api)
            }
        }
    };
}

api! {
    abi_version: "audiocpp_abi_version" = fn() -> u32;
    last_error: "audiocpp_last_error" = fn() -> *const c_char;
    registry_create: "audiocpp_registry_create" = fn(*const c_char, *mut *mut Registry) -> Status;
    registry_free: "audiocpp_registry_free" = fn(*mut Registry);
    model_load: "audiocpp_model_load" = fn(*mut Registry, *const c_char, *const ModelConfig, *const Options, *mut *mut Model) -> Status;
    model_free: "audiocpp_model_free" = fn(*mut Model);
    session_create: "audiocpp_session_create" = fn(*const Model, *const c_char, *const c_char, *const BackendConfig, *const Options, *mut *mut Session) -> Status;
    session_free: "audiocpp_session_free" = fn(*mut Session);
    session_run: "audiocpp_session_run" = fn(*mut Session, *const Request, *mut *mut Output) -> Status;
    request_create: "audiocpp_request_create" = fn() -> *mut Request;
    request_free: "audiocpp_request_free" = fn(*mut Request);
    request_set_text: "audiocpp_request_set_text" = fn(*mut Request, *const c_char, *const c_char) -> Status;
    request_set_option: "audiocpp_request_set_option" = fn(*mut Request, *const c_char, *const c_char) -> Status;
    result_audio: "audiocpp_result_audio" = fn(*const Output, *mut *const f32, *mut usize, *mut c_int, *mut c_int) -> Status;
    result_free: "audiocpp_result_free" = fn(*mut Output);
}

impl Api {
    /// The detail of the last failing call on this thread.
    pub fn error(&self) -> String {
        // SAFETY: the library returns a NUL-terminated string that stays valid
        // until the next call on this thread.
        unsafe {
            let text = (self.last_error)();
            if text.is_null() {
                return "unknown audio.cpp error".into();
            }
            CStr::from_ptr(text).to_string_lossy().into_owned()
        }
    }

    pub fn check(&self, status: Status) -> Result<(), String> {
        if status == OK {
            Ok(())
        } else {
            Err(self.error())
        }
    }
}
