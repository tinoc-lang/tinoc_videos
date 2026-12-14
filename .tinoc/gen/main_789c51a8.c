#if !defined(_WIN32) && !defined(_XOPEN_SOURCE) && !defined(_GNU_SOURCE)
#define _XOPEN_SOURCE 700
#endif
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <stdio.h>

#if defined(__GNUC__) || defined(__clang__) || defined(__TINYC__)
#define TNC_UNUSED __attribute__((unused))
#else
#define TNC_UNUSED
#endif

typedef struct {
    const uint8_t *ptr;
    size_t len;
} str_t;

TNC_UNUSED static inline bool tinoc_str_eq(str_t a, str_t b)
{
    return a.len == b.len && (a.len == 0 || memcmp(a.ptr, b.ptr, a.len) == 0);
}
TNC_UNUSED static inline void tinoc_trap(const char *msg)
{
    (void)fprintf(stderr, "tinoc runtime error: %s\n", msg);
    abort();
}
TNC_UNUSED static inline size_t tinoc_idx_s(int64_t idx, size_t len)
{
#ifndef TINOC_RELEASE
    if (idx < 0 || (uint64_t)idx >= (uint64_t)len) tinoc_trap("index out of bounds");
#else
    (void)len;
#endif
    return (size_t)idx;
}
TNC_UNUSED static inline size_t tinoc_idx_u(uint64_t idx, size_t len)
{
#ifndef TINOC_RELEASE
    if (idx >= (uint64_t)len) tinoc_trap("index out of bounds");
#else
    (void)len;
#endif
    return (size_t)idx;
}
TNC_UNUSED static inline size_t tinoc_bound_s(int64_t v)
{
#ifndef TINOC_RELEASE
    if (v < 0) tinoc_trap("negative slice bound");
#else
    if (v < 0) return 0;
#endif
    return (size_t)v;
}
TNC_UNUSED static inline const uint8_t *tinoc_str_at_s(str_t s, int64_t idx)
{ return s.ptr + tinoc_idx_s(idx, s.len); }
TNC_UNUSED static inline const uint8_t *tinoc_str_at_u(str_t s, uint64_t idx)
{ return s.ptr + tinoc_idx_u(idx, s.len); }
TNC_UNUSED static inline str_t tinoc_str_slice(str_t s, size_t lo, size_t hi)
{
    if (hi > s.len) hi = s.len;
    if (lo > hi) lo = hi;
    return (str_t){ .ptr = lo ? s.ptr + lo : s.ptr, .len = hi - lo };
}
TNC_UNUSED static inline str_t tinoc_str_tail(str_t s, size_t lo)
{
    if (lo > s.len) lo = s.len;
    return (str_t){ .ptr = lo ? s.ptr + lo : s.ptr, .len = s.len - lo };
}

TNC_UNUSED static inline size_t tinoc_add_usize(size_t a, size_t b) { return (size_t)((size_t)(size_t)a + (size_t)(size_t)b); }
TNC_UNUSED static inline size_t tinoc_sub_usize(size_t a, size_t b) { return (size_t)((size_t)(size_t)a - (size_t)(size_t)b); }
TNC_UNUSED static inline size_t tinoc_mul_usize(size_t a, size_t b) { return (size_t)((size_t)(size_t)a * (size_t)(size_t)b); }

typedef int32_t tnc_m5__MemErr;
#define tnc_m5__MemErr_OutOfMemory ((tnc_m5__MemErr)1LL)
#define tnc_m5__MemErr_InvalidAlign ((tnc_m5__MemErr)2LL)
#define tnc_m5__MemErr_Overflow ((tnc_m5__MemErr)3LL)
#define tnc_m5__MemErr_BufferTooSmall ((tnc_m5__MemErr)4LL)

typedef int32_t tnc_m7__Utf8Err;
#define tnc_m7__Utf8Err_Empty ((tnc_m7__Utf8Err)1LL)
#define tnc_m7__Utf8Err_InvalidByte ((tnc_m7__Utf8Err)2LL)
#define tnc_m7__Utf8Err_Truncated ((tnc_m7__Utf8Err)3LL)
#define tnc_m7__Utf8Err_Overlong ((tnc_m7__Utf8Err)4LL)
#define tnc_m7__Utf8Err_InvalidCodepoint ((tnc_m7__Utf8Err)5LL)
#define tnc_m7__Utf8Err_BufferTooSmall ((tnc_m7__Utf8Err)6LL)

typedef int32_t tnc_m6__ParseErr;
#define tnc_m6__ParseErr_Empty ((tnc_m6__ParseErr)1LL)
#define tnc_m6__ParseErr_InvalidDigit ((tnc_m6__ParseErr)2LL)
#define tnc_m6__ParseErr_Overflow ((tnc_m6__ParseErr)3LL)

typedef int32_t tnc_m8__Level;
#define tnc_m8__Level_Info ((tnc_m8__Level)0LL)
#define tnc_m8__Level_Warn ((tnc_m8__Level)1LL)
#define tnc_m8__Level_Err ((tnc_m8__Level)2LL)

typedef int32_t tnc_m8__SampleErr;
#define tnc_m8__SampleErr_NotFound ((tnc_m8__SampleErr)1LL)
#define tnc_m8__SampleErr_Timeout ((tnc_m8__SampleErr)2LL)

typedef int32_t tnc_m2__IoErr;
#define tnc_m2__IoErr_ReadFailed ((tnc_m2__IoErr)1LL)
#define tnc_m2__IoErr_WriteFailed ((tnc_m2__IoErr)2LL)
#define tnc_m2__IoErr_InvalidFd ((tnc_m2__IoErr)3LL)

typedef int32_t tnc_m2__IoTestMode;
#define tnc_m2__IoTestMode_Fast ((tnc_m2__IoTestMode)0LL)
#define tnc_m2__IoTestMode_Safe ((tnc_m2__IoTestMode)1LL)

typedef struct tnc_m5__Arena tnc_m5__Arena;
typedef struct tnc_m5__ArenaTemp tnc_m5__ArenaTemp;
typedef struct tnc_m5__Allocator tnc_m5__Allocator;
typedef struct tnc_m5__FixedBufferAllocator tnc_m5__FixedBufferAllocator;
typedef struct tnc_m5__PoolNode tnc_m5__PoolNode;
typedef struct tnc_m5__PoolAllocator tnc_m5__PoolAllocator;
typedef struct tnc_m5__TrackingAllocator tnc_m5__TrackingAllocator;
typedef struct tnc_m7__DecodedChar tnc_m7__DecodedChar;
typedef struct tnc_m7__CodepointIter tnc_m7__CodepointIter;
typedef struct tnc_m6__SplitIter tnc_m6__SplitIter;
typedef struct tnc_m6__SplitByteIter tnc_m6__SplitByteIter;
typedef struct tnc_m6__LineIter tnc_m6__LineIter;
typedef struct tnc_m4__String tnc_m4__String;
typedef struct tnc_m8__Vec2 tnc_m8__Vec2;
typedef struct tnc_m8__UserRec tnc_m8__UserRec;
typedef struct tnc_m2__IoTestPoint tnc_m2__IoTestPoint;
typedef struct tnc_m3__Option__tnc_m4__String tnc_m3__Option__tnc_m4__String;
typedef struct tnc_m3__Option__u8 tnc_m3__Option__u8;
typedef struct tnc_m3__Option__usize tnc_m3__Option__usize;
typedef struct tnc_m3__Option__str tnc_m3__Option__str;
typedef struct tnc_m3__Option__i32 tnc_m3__Option__i32;
typedef struct tnc_m3__Option__bool tnc_m3__Option__bool;
typedef struct tnc_m3__Option__u64 tnc_m3__Option__u64;
typedef struct tnc_m3__Option__f64 tnc_m3__Option__f64;
typedef struct tnc_m3__Option__tnc_m3__Option__i32 tnc_m3__Option__tnc_m3__Option__i32;
typedef struct tnc_m3__Option__char tnc_m3__Option__char;

typedef struct tnc_slice_4 tnc_slice_4;
typedef struct tnc_slice_5 tnc_slice_5;
typedef struct tnc_res_6 tnc_res_6;
typedef struct tnc_res_7 tnc_res_7;
typedef struct tnc_res_8 tnc_res_8;
typedef struct tnc_res_9 tnc_res_9;
typedef struct tnc_res_10 tnc_res_10;
typedef struct tnc_res_11 tnc_res_11;
typedef struct tnc_res_12 tnc_res_12;
typedef struct tnc_res_13 tnc_res_13;
typedef struct tnc_res_14 tnc_res_14;
typedef struct tnc_slice_15 tnc_slice_15;
typedef tnc_m2__IoErr tnc_res_16;
typedef struct tnc_res_17 tnc_res_17;
typedef struct tnc_res_18 tnc_res_18;
typedef struct tnc_res_19 tnc_res_19;
typedef struct tnc_arr_20 tnc_arr_20;
typedef struct tnc_arr_24 tnc_arr_24;
typedef struct tnc_arr_25 tnc_arr_25;
typedef struct tnc_arr_26 tnc_arr_26;
typedef struct tnc_arr_27 tnc_arr_27;
typedef struct tnc_arr_28 tnc_arr_28;
typedef struct tnc_arr_29 tnc_arr_29;
typedef struct tnc_arr_30 tnc_arr_30;
typedef struct tnc_arr_31 tnc_arr_31;
typedef struct tnc_arr_32 tnc_arr_32;
typedef struct tnc_slice_33 tnc_slice_33;
typedef struct tnc_slice_34 tnc_slice_34;
typedef struct tnc_arr_35 tnc_arr_35;
typedef struct tnc_slice_36 tnc_slice_36;
typedef struct tnc_res_37 tnc_res_37;
typedef struct tnc_arr_38 tnc_arr_38;
typedef struct tnc_res_39 tnc_res_39;
typedef struct tnc_arr_40 tnc_arr_40;
typedef struct tnc_arr_41 tnc_arr_41;
typedef struct tnc_arr_42 tnc_arr_42;
typedef struct tnc_arr_43 tnc_arr_43;
typedef struct tnc_arr_44 tnc_arr_44;
typedef struct tnc_arr_45 tnc_arr_45;
typedef struct tnc_arr_46 tnc_arr_46;

typedef void * (*tnc_fn_1)(void *, size_t, size_t);
typedef void * (*tnc_fn_2)(void *, void *, size_t, size_t, size_t);
typedef void (*tnc_fn_3)(void *, void *, size_t, size_t);
typedef int32_t (*tnc_fn_21)(int32_t);
typedef uint64_t (*tnc_fn_22)(int32_t);
typedef bool (*tnc_fn_23)(int32_t);

struct tnc_slice_4 { uint8_t *ptr; size_t len; };
struct tnc_slice_5 { uint8_t const *ptr; size_t len; };
struct tnc_slice_15 { str_t const *ptr; size_t len; };
struct tnc_slice_33 { int32_t *ptr; size_t len; };
struct tnc_slice_34 { uint64_t *ptr; size_t len; };
struct tnc_slice_36 { int32_t const *ptr; size_t len; };

struct tnc_m5__Arena
{
    uint8_t * base;
    size_t cap;
    size_t offset;
    size_t last_offset;
    bool owns_backing;
};

struct tnc_m5__ArenaTemp
{
    tnc_m5__Arena * arena;
    size_t saved_offset;
    size_t saved_last_offset;
};

struct tnc_m5__Allocator
{
    void * ctx;
    tnc_fn_1 alloc_fn;
    tnc_fn_2 realloc_fn;
    tnc_fn_3 free_fn;
};

struct tnc_m5__FixedBufferAllocator
{
    tnc_slice_4 buf;
    size_t offset;
    size_t last_offset;
};

struct tnc_m5__PoolNode
{
    tnc_m5__PoolNode * next;
};

struct tnc_m5__PoolAllocator
{
    tnc_slice_4 buf;
    size_t stride;
    size_t total;
    size_t used;
    tnc_m5__PoolNode * free_head;
};

struct tnc_m5__TrackingAllocator
{
    tnc_m5__Allocator parent;
    size_t alloc_count;
    size_t free_count;
    size_t realloc_count;
    size_t live_bytes;
    size_t peak_bytes;
    size_t total_bytes;
};

struct tnc_m7__DecodedChar
{
    uint32_t cp;
    size_t len;
};

struct tnc_m7__CodepointIter
{
    str_t rest;
};

struct tnc_m6__SplitIter
{
    str_t src;
    str_t sep;
    size_t pos;
    bool done;
};

struct tnc_m6__SplitByteIter
{
    str_t src;
    uint8_t sep;
    size_t pos;
    bool done;
};

struct tnc_m6__LineIter
{
    str_t src;
    size_t pos;
};

struct tnc_m4__String
{
    uint8_t * data;
    size_t count;
    size_t capacity;
    tnc_m5__Allocator alloc;
};

struct tnc_m8__Vec2
{
    int32_t x;
    int32_t y;
};

struct tnc_m8__UserRec
{
    str_t name;
    tnc_m8__Vec2 pos;
    tnc_m8__Level level;
};

struct tnc_m2__IoTestPoint
{
    int32_t x;
    int32_t y;
};

struct tnc_m3__Option__tnc_m4__String
{
    bool has_val;
    tnc_m4__String val;
};

struct tnc_m3__Option__u8
{
    bool has_val;
    uint8_t val;
};

struct tnc_m3__Option__usize
{
    bool has_val;
    size_t val;
};

struct tnc_m3__Option__str
{
    bool has_val;
    str_t val;
};

struct tnc_m3__Option__i32
{
    bool has_val;
    int32_t val;
};

struct tnc_m3__Option__bool
{
    bool has_val;
    bool val;
};

struct tnc_m3__Option__u64
{
    bool has_val;
    uint64_t val;
};

struct tnc_m3__Option__f64
{
    bool has_val;
    double val;
};

struct tnc_m3__Option__tnc_m3__Option__i32
{
    bool has_val;
    tnc_m3__Option__i32 val;
};

struct tnc_m3__Option__char
{
    bool has_val;
    unsigned char val;
};

struct tnc_res_6 { bool is_err; union { tnc_m5__Arena ok; tnc_m5__MemErr err; }; };
struct tnc_res_7 { bool is_err; union { void * ok; tnc_m5__MemErr err; }; };
struct tnc_res_8 { bool is_err; union { tnc_slice_4 ok; tnc_m5__MemErr err; }; };
struct tnc_res_9 { bool is_err; union { size_t ok; tnc_m7__Utf8Err err; }; };
struct tnc_res_10 { bool is_err; union { tnc_m7__DecodedChar ok; tnc_m7__Utf8Err err; }; };
struct tnc_res_11 { bool is_err; union { uint64_t ok; tnc_m6__ParseErr err; }; };
struct tnc_res_12 { bool is_err; union { int64_t ok; tnc_m6__ParseErr err; }; };
struct tnc_res_13 { bool is_err; union { double ok; tnc_m6__ParseErr err; }; };
struct tnc_res_14 { bool is_err; union { bool ok; tnc_m6__ParseErr err; }; };
struct tnc_res_17 { bool is_err; union { size_t ok; tnc_m2__IoErr err; }; };
struct tnc_res_18 { bool is_err; union { tnc_m4__String ok; tnc_m2__IoErr err; }; };
struct tnc_res_19 { bool is_err; union { tnc_m3__Option__tnc_m4__String ok; tnc_m2__IoErr err; }; };
struct tnc_arr_20 { int32_t data[2]; };
struct tnc_arr_24 { uint8_t data[4]; };
struct tnc_arr_25 { uint8_t data[2]; };
struct tnc_arr_26 { uint8_t data[6]; };
struct tnc_arr_27 { uint8_t data[3]; };
struct tnc_arr_28 { uint8_t data[5]; };
struct tnc_arr_29 { uint8_t data[128]; };
struct tnc_arr_30 { uint8_t data[64]; };
struct tnc_arr_31 { uint8_t data[32]; };
struct tnc_arr_32 { uint8_t data[256]; };
struct tnc_arr_35 { int32_t data[4]; };
struct tnc_res_37 { bool is_err; union { tnc_slice_33 ok; tnc_m5__MemErr err; }; };
struct tnc_arr_38 { uint8_t data[16]; };
struct tnc_res_39 { bool is_err; union { int64_t * ok; tnc_m5__MemErr err; }; };
struct tnc_arr_40 { uint8_t data[1]; };
struct tnc_arr_41 { uint8_t data[8]; };
struct tnc_arr_42 { str_t data[3]; };
struct tnc_arr_43 { uint8_t data[24]; };
struct tnc_arr_44 { int32_t data[3]; };
struct tnc_arr_45 { tnc_m8__Vec2 data[2]; };
struct tnc_arr_46 { uint8_t data[1024]; };

TNC_UNUSED static inline tnc_slice_4 tinoc_mk_tnc_slice_4(uint8_t *ptr, size_t len, size_t lo, size_t hi) {
    if (hi > len) hi = len;
    if (lo > hi) lo = hi;
    return (tnc_slice_4){ .ptr = lo ? ptr + lo : ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_4 tinoc_slice_tnc_slice_4(tnc_slice_4 s, size_t lo, size_t hi) {
    if (hi > s.len) hi = s.len;
    if (lo > hi) lo = hi;
    return (tnc_slice_4){ .ptr = lo ? s.ptr + lo : s.ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_4 tinoc_tail_tnc_slice_4(tnc_slice_4 s, size_t lo) {
    if (lo > s.len) lo = s.len;
    return (tnc_slice_4){ .ptr = lo ? s.ptr + lo : s.ptr, .len = s.len - lo };
}
TNC_UNUSED static inline uint8_t *tinoc_at_s_tnc_slice_4(tnc_slice_4 s, int64_t idx) { return s.ptr + tinoc_idx_s(idx, s.len); }
TNC_UNUSED static inline uint8_t *tinoc_at_u_tnc_slice_4(tnc_slice_4 s, uint64_t idx) { return s.ptr + tinoc_idx_u(idx, s.len); }
TNC_UNUSED static inline tnc_slice_5 tinoc_mk_tnc_slice_5(uint8_t const *ptr, size_t len, size_t lo, size_t hi) {
    if (hi > len) hi = len;
    if (lo > hi) lo = hi;
    return (tnc_slice_5){ .ptr = lo ? ptr + lo : ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_5 tinoc_slice_tnc_slice_5(tnc_slice_5 s, size_t lo, size_t hi) {
    if (hi > s.len) hi = s.len;
    if (lo > hi) lo = hi;
    return (tnc_slice_5){ .ptr = lo ? s.ptr + lo : s.ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_5 tinoc_tail_tnc_slice_5(tnc_slice_5 s, size_t lo) {
    if (lo > s.len) lo = s.len;
    return (tnc_slice_5){ .ptr = lo ? s.ptr + lo : s.ptr, .len = s.len - lo };
}
TNC_UNUSED static inline uint8_t const *tinoc_at_s_tnc_slice_5(tnc_slice_5 s, int64_t idx) { return s.ptr + tinoc_idx_s(idx, s.len); }
TNC_UNUSED static inline uint8_t const *tinoc_at_u_tnc_slice_5(tnc_slice_5 s, uint64_t idx) { return s.ptr + tinoc_idx_u(idx, s.len); }
TNC_UNUSED static inline tnc_slice_15 tinoc_mk_tnc_slice_15(str_t const *ptr, size_t len, size_t lo, size_t hi) {
    if (hi > len) hi = len;
    if (lo > hi) lo = hi;
    return (tnc_slice_15){ .ptr = lo ? ptr + lo : ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_15 tinoc_slice_tnc_slice_15(tnc_slice_15 s, size_t lo, size_t hi) {
    if (hi > s.len) hi = s.len;
    if (lo > hi) lo = hi;
    return (tnc_slice_15){ .ptr = lo ? s.ptr + lo : s.ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_15 tinoc_tail_tnc_slice_15(tnc_slice_15 s, size_t lo) {
    if (lo > s.len) lo = s.len;
    return (tnc_slice_15){ .ptr = lo ? s.ptr + lo : s.ptr, .len = s.len - lo };
}
TNC_UNUSED static inline str_t const *tinoc_at_s_tnc_slice_15(tnc_slice_15 s, int64_t idx) { return s.ptr + tinoc_idx_s(idx, s.len); }
TNC_UNUSED static inline str_t const *tinoc_at_u_tnc_slice_15(tnc_slice_15 s, uint64_t idx) { return s.ptr + tinoc_idx_u(idx, s.len); }
TNC_UNUSED static inline tnc_slice_33 tinoc_mk_tnc_slice_33(int32_t *ptr, size_t len, size_t lo, size_t hi) {
    if (hi > len) hi = len;
    if (lo > hi) lo = hi;
    return (tnc_slice_33){ .ptr = lo ? ptr + lo : ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_33 tinoc_slice_tnc_slice_33(tnc_slice_33 s, size_t lo, size_t hi) {
    if (hi > s.len) hi = s.len;
    if (lo > hi) lo = hi;
    return (tnc_slice_33){ .ptr = lo ? s.ptr + lo : s.ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_33 tinoc_tail_tnc_slice_33(tnc_slice_33 s, size_t lo) {
    if (lo > s.len) lo = s.len;
    return (tnc_slice_33){ .ptr = lo ? s.ptr + lo : s.ptr, .len = s.len - lo };
}
TNC_UNUSED static inline int32_t *tinoc_at_s_tnc_slice_33(tnc_slice_33 s, int64_t idx) { return s.ptr + tinoc_idx_s(idx, s.len); }
TNC_UNUSED static inline int32_t *tinoc_at_u_tnc_slice_33(tnc_slice_33 s, uint64_t idx) { return s.ptr + tinoc_idx_u(idx, s.len); }
TNC_UNUSED static inline tnc_slice_36 tinoc_ro_tnc_slice_33(tnc_slice_33 s) { return (tnc_slice_36){ .ptr = s.ptr, .len = s.len }; }
TNC_UNUSED static inline tnc_slice_34 tinoc_mk_tnc_slice_34(uint64_t *ptr, size_t len, size_t lo, size_t hi) {
    if (hi > len) hi = len;
    if (lo > hi) lo = hi;
    return (tnc_slice_34){ .ptr = lo ? ptr + lo : ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_34 tinoc_slice_tnc_slice_34(tnc_slice_34 s, size_t lo, size_t hi) {
    if (hi > s.len) hi = s.len;
    if (lo > hi) lo = hi;
    return (tnc_slice_34){ .ptr = lo ? s.ptr + lo : s.ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_34 tinoc_tail_tnc_slice_34(tnc_slice_34 s, size_t lo) {
    if (lo > s.len) lo = s.len;
    return (tnc_slice_34){ .ptr = lo ? s.ptr + lo : s.ptr, .len = s.len - lo };
}
TNC_UNUSED static inline uint64_t *tinoc_at_s_tnc_slice_34(tnc_slice_34 s, int64_t idx) { return s.ptr + tinoc_idx_s(idx, s.len); }
TNC_UNUSED static inline uint64_t *tinoc_at_u_tnc_slice_34(tnc_slice_34 s, uint64_t idx) { return s.ptr + tinoc_idx_u(idx, s.len); }
TNC_UNUSED static inline tnc_slice_36 tinoc_mk_tnc_slice_36(int32_t const *ptr, size_t len, size_t lo, size_t hi) {
    if (hi > len) hi = len;
    if (lo > hi) lo = hi;
    return (tnc_slice_36){ .ptr = lo ? ptr + lo : ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_36 tinoc_slice_tnc_slice_36(tnc_slice_36 s, size_t lo, size_t hi) {
    if (hi > s.len) hi = s.len;
    if (lo > hi) lo = hi;
    return (tnc_slice_36){ .ptr = lo ? s.ptr + lo : s.ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_36 tinoc_tail_tnc_slice_36(tnc_slice_36 s, size_t lo) {
    if (lo > s.len) lo = s.len;
    return (tnc_slice_36){ .ptr = lo ? s.ptr + lo : s.ptr, .len = s.len - lo };
}
TNC_UNUSED static inline int32_t const *tinoc_at_s_tnc_slice_36(tnc_slice_36 s, int64_t idx) { return s.ptr + tinoc_idx_s(idx, s.len); }
TNC_UNUSED static inline int32_t const *tinoc_at_u_tnc_slice_36(tnc_slice_36 s, uint64_t idx) { return s.ptr + tinoc_idx_u(idx, s.len); }

TNC_UNUSED static inline str_t tinoc_enum_name_tnc_m5__MemErr(tnc_m5__MemErr e)
{
    switch (e)
    {
        case 1LL: return (str_t){ .ptr = (const uint8_t *)"OutOfMemory", .len = 11 };
        case 2LL: return (str_t){ .ptr = (const uint8_t *)"InvalidAlign", .len = 12 };
        case 3LL: return (str_t){ .ptr = (const uint8_t *)"Overflow", .len = 8 };
        case 4LL: return (str_t){ .ptr = (const uint8_t *)"BufferTooSmall", .len = 14 };
        default: return (str_t){ .ptr = (const uint8_t *)"Unknown", .len = 7 };
    }
}

TNC_UNUSED static inline str_t tinoc_err_name_tnc_m5__MemErr(tnc_m5__MemErr e)
{
    return tinoc_enum_name_tnc_m5__MemErr(e);
}

TNC_UNUSED static inline str_t tinoc_enum_name_tnc_m7__Utf8Err(tnc_m7__Utf8Err e)
{
    switch (e)
    {
        case 1LL: return (str_t){ .ptr = (const uint8_t *)"Empty", .len = 5 };
        case 2LL: return (str_t){ .ptr = (const uint8_t *)"InvalidByte", .len = 11 };
        case 3LL: return (str_t){ .ptr = (const uint8_t *)"Truncated", .len = 9 };
        case 4LL: return (str_t){ .ptr = (const uint8_t *)"Overlong", .len = 8 };
        case 5LL: return (str_t){ .ptr = (const uint8_t *)"InvalidCodepoint", .len = 16 };
        case 6LL: return (str_t){ .ptr = (const uint8_t *)"BufferTooSmall", .len = 14 };
        default: return (str_t){ .ptr = (const uint8_t *)"Unknown", .len = 7 };
    }
}

TNC_UNUSED static inline str_t tinoc_err_name_tnc_m7__Utf8Err(tnc_m7__Utf8Err e)
{
    return tinoc_enum_name_tnc_m7__Utf8Err(e);
}

TNC_UNUSED static inline str_t tinoc_enum_name_tnc_m6__ParseErr(tnc_m6__ParseErr e)
{
    switch (e)
    {
        case 1LL: return (str_t){ .ptr = (const uint8_t *)"Empty", .len = 5 };
        case 2LL: return (str_t){ .ptr = (const uint8_t *)"InvalidDigit", .len = 12 };
        case 3LL: return (str_t){ .ptr = (const uint8_t *)"Overflow", .len = 8 };
        default: return (str_t){ .ptr = (const uint8_t *)"Unknown", .len = 7 };
    }
}

TNC_UNUSED static inline str_t tinoc_err_name_tnc_m6__ParseErr(tnc_m6__ParseErr e)
{
    return tinoc_enum_name_tnc_m6__ParseErr(e);
}

TNC_UNUSED static inline str_t tinoc_enum_name_tnc_m8__Level(tnc_m8__Level e)
{
    switch (e)
    {
        case 0LL: return (str_t){ .ptr = (const uint8_t *)"Info", .len = 4 };
        case 1LL: return (str_t){ .ptr = (const uint8_t *)"Warn", .len = 4 };
        case 2LL: return (str_t){ .ptr = (const uint8_t *)"Err", .len = 3 };
        default: return (str_t){ .ptr = (const uint8_t *)"Unknown", .len = 7 };
    }
}

TNC_UNUSED static inline str_t tinoc_enum_name_tnc_m8__SampleErr(tnc_m8__SampleErr e)
{
    switch (e)
    {
        case 1LL: return (str_t){ .ptr = (const uint8_t *)"NotFound", .len = 8 };
        case 2LL: return (str_t){ .ptr = (const uint8_t *)"Timeout", .len = 7 };
        default: return (str_t){ .ptr = (const uint8_t *)"Unknown", .len = 7 };
    }
}

TNC_UNUSED static inline str_t tinoc_err_name_tnc_m8__SampleErr(tnc_m8__SampleErr e)
{
    return tinoc_enum_name_tnc_m8__SampleErr(e);
}

TNC_UNUSED static inline str_t tinoc_enum_name_tnc_m2__IoErr(tnc_m2__IoErr e)
{
    switch (e)
    {
        case 1LL: return (str_t){ .ptr = (const uint8_t *)"ReadFailed", .len = 10 };
        case 2LL: return (str_t){ .ptr = (const uint8_t *)"WriteFailed", .len = 11 };
        case 3LL: return (str_t){ .ptr = (const uint8_t *)"InvalidFd", .len = 9 };
        default: return (str_t){ .ptr = (const uint8_t *)"Unknown", .len = 7 };
    }
}

TNC_UNUSED static inline str_t tinoc_err_name_tnc_m2__IoErr(tnc_m2__IoErr e)
{
    return tinoc_enum_name_tnc_m2__IoErr(e);
}

TNC_UNUSED static inline str_t tinoc_enum_name_tnc_m2__IoTestMode(tnc_m2__IoTestMode e)
{
    switch (e)
    {
        case 0LL: return (str_t){ .ptr = (const uint8_t *)"Fast", .len = 4 };
        case 1LL: return (str_t){ .ptr = (const uint8_t *)"Safe", .len = 4 };
        default: return (str_t){ .ptr = (const uint8_t *)"Unknown", .len = 7 };
    }
}

static size_t const tnc_m5__DEFAULT_ALIGN = 16ULL;
static size_t const tnc_m5__USIZE_MAX = ~((size_t)(0));
static int32_t const tnc_m2__STDIN_FD = 0;
static int32_t const tnc_m2__STDOUT_FD = 1;
static int32_t const tnc_m2__STDERR_FD = 2;

TNC_UNUSED static void tnc_m5__oom_panic(str_t const msg);
TNC_UNUSED static bool tnc_m5__is_power_of_two(size_t const x);
TNC_UNUSED static tnc_res_7 tnc_a5__Allocator__try_alloc(tnc_m5__Allocator const a, size_t const size, size_t const align);
TNC_UNUSED static void * tnc_a5__Allocator__alloc(tnc_m5__Allocator const a, size_t const size, size_t const align);
TNC_UNUSED static tnc_res_7 tnc_a5__Allocator__try_realloc(tnc_m5__Allocator const a, void * const ptr, size_t const old_size, size_t const new_size, size_t const align);
TNC_UNUSED static void * tnc_a5__Allocator__realloc(tnc_m5__Allocator const a, void * const ptr, size_t const old_size, size_t const new_size, size_t const align);
TNC_UNUSED static void tnc_a5__Allocator__free(tnc_m5__Allocator const a, void * const ptr, size_t const old_size, size_t const align);
TNC_UNUSED static void * tnc_m5__heap_alloc_impl(void * const ctx, size_t const size, size_t const align);
TNC_UNUSED static void * tnc_m5__heap_realloc_impl(void * const ctx, void * const ptr, size_t const old_size, size_t const new_size, size_t const align);
TNC_UNUSED static void tnc_m5__heap_free_impl(void * const ctx, void * const ptr, size_t const old_size, size_t const align);
TNC_UNUSED static tnc_m5__Allocator tnc_m5__heap_allocator(void);
TNC_UNUSED static tnc_m4__String tnc_a4__String__init_in(tnc_m5__Allocator const alloc);
TNC_UNUSED static tnc_m4__String tnc_a4__String__with_capacity_in(tnc_m5__Allocator const alloc, size_t const cap);
TNC_UNUSED static tnc_m4__String tnc_a4__String__with_capacity(size_t const cap);
TNC_UNUSED static void tnc_a4__String__deinit(tnc_m4__String * const s);
TNC_UNUSED static void tnc_a4__String__reserve(tnc_m4__String * const s, size_t const extra);
TNC_UNUSED static str_t tnc_a4__String__as_str(tnc_m4__String const * const s);
TNC_UNUSED static void tnc_a4__String__push_byte(tnc_m4__String * const s, uint8_t const b);
TNC_UNUSED static void tnc_a4__String__push_str(tnc_m4__String * const s, str_t const text);
TNC_UNUSED static size_t tnc_m8__write_until_placeholder(tnc_m4__String * const out, str_t const tmpl, size_t const start, bool * const found);
TNC_UNUSED static void tnc_m8__write_template_tail(tnc_m4__String * const out, str_t const tmpl, size_t const start);
TNC_UNUSED static tnc_res_16 tnc_m2__write_all(int32_t const fd, tnc_slice_5 const data);
TNC_UNUSED static tnc_res_16 tnc_m2__write_str(int32_t const fd, str_t const s);
TNC_UNUSED static void tnc_m8__format_into__str(tnc_m4__String * const out, str_t const val);
TNC_UNUSED static void tnc_m8__formatf_into__P1_str(tnc_m4__String * const out, str_t const tmpl, str_t const __pack_0);
TNC_UNUSED static tnc_m4__String tnc_m8__format__P1_str(str_t const tmpl, str_t const __pack_0);
TNC_UNUSED static void tnc_m2__fprintlnf__P1_str(int32_t const fd, str_t const tmpl, str_t const __pack_0);
TNC_UNUSED static void tnc_m2__printlnf__P1_str(str_t const tmpl, str_t const __pack_0);

TNC_UNUSED static void tnc_m5__oom_panic(str_t const msg)
{
    (void)msg;
    write(2, (void const *)(msg.ptr), msg.len);
    abort();
}

TNC_UNUSED static bool tnc_m5__is_power_of_two(size_t const x)
{
    (void)x;
    return (x != 0ULL) && ((x & tinoc_sub_usize(x, 1ULL)) == 0ULL);
}

TNC_UNUSED static tnc_res_7 tnc_a5__Allocator__try_alloc(tnc_m5__Allocator const a, size_t const size, size_t const align)
{
    (void)a;
    (void)size;
    (void)align;
    if ((align != 0ULL) && (!tnc_m5__is_power_of_two(align)))
    {
        return (tnc_res_7){ .is_err = true, .err = tnc_m5__MemErr_InvalidAlign };
    }
    size_t req_align = align;
    if (req_align == 0ULL)
    {
        req_align = tnc_m5__DEFAULT_ALIGN;
    }
    void * const p = a.alloc_fn(a.ctx, size, req_align);
    if (p == NULL)
    {
        return (tnc_res_7){ .is_err = true, .err = tnc_m5__MemErr_OutOfMemory };
    }
    return (tnc_res_7){ .is_err = false, .ok = p };
}

TNC_UNUSED static void * tnc_a5__Allocator__alloc(tnc_m5__Allocator const a, size_t const size, size_t const align)
{
    (void)a;
    (void)size;
    (void)align;
    tnc_res_7 _tnc_res_1 = tnc_a5__Allocator__try_alloc(a, size, align);
    void * _tnc_cat_1;
    if (_tnc_res_1.is_err)
    {
        tnc_m5__oom_panic((str_t){ .ptr = (const uint8_t *)"std.mem: Allocator.alloc out of memory\n", .len = 39 });
        return NULL;
    }
    else
    {
        _tnc_cat_1 = _tnc_res_1.ok;
    }
    return _tnc_cat_1;
}

TNC_UNUSED static tnc_res_7 tnc_a5__Allocator__try_realloc(tnc_m5__Allocator const a, void * const ptr, size_t const old_size, size_t const new_size, size_t const align)
{
    (void)a;
    (void)ptr;
    (void)old_size;
    (void)new_size;
    (void)align;
    if ((align != 0ULL) && (!tnc_m5__is_power_of_two(align)))
    {
        return (tnc_res_7){ .is_err = true, .err = tnc_m5__MemErr_InvalidAlign };
    }
    size_t req_align = align;
    if (req_align == 0ULL)
    {
        req_align = tnc_m5__DEFAULT_ALIGN;
    }
    void * const p = a.realloc_fn(a.ctx, ptr, old_size, new_size, req_align);
    if (p == NULL)
    {
        return (tnc_res_7){ .is_err = true, .err = tnc_m5__MemErr_OutOfMemory };
    }
    return (tnc_res_7){ .is_err = false, .ok = p };
}

TNC_UNUSED static void * tnc_a5__Allocator__realloc(tnc_m5__Allocator const a, void * const ptr, size_t const old_size, size_t const new_size, size_t const align)
{
    (void)a;
    (void)ptr;
    (void)old_size;
    (void)new_size;
    (void)align;
    tnc_res_7 _tnc_res_1 = tnc_a5__Allocator__try_realloc(a, ptr, old_size, new_size, align);
    void * _tnc_cat_1;
    if (_tnc_res_1.is_err)
    {
        tnc_m5__oom_panic((str_t){ .ptr = (const uint8_t *)"std.mem: Allocator.realloc out of memory\n", .len = 41 });
        return NULL;
    }
    else
    {
        _tnc_cat_1 = _tnc_res_1.ok;
    }
    return _tnc_cat_1;
}

TNC_UNUSED static void tnc_a5__Allocator__free(tnc_m5__Allocator const a, void * const ptr, size_t const old_size, size_t const align)
{
    (void)a;
    (void)ptr;
    (void)old_size;
    (void)align;
    if (ptr == NULL)
    {
        return;
    }
    size_t req_align = align;
    if (req_align == 0ULL)
    {
        req_align = tnc_m5__DEFAULT_ALIGN;
    }
    a.free_fn(a.ctx, ptr, old_size, req_align);
}

TNC_UNUSED static void * tnc_m5__heap_alloc_impl(void * const ctx, size_t const size, size_t const align)
{
    (void)ctx;
    (void)size;
    (void)align;
    size_t req = size;
    if (req == 0ULL)
    {
        req = 1ULL;
    }
    return malloc(req);
}

TNC_UNUSED static void * tnc_m5__heap_realloc_impl(void * const ctx, void * const ptr, size_t const old_size, size_t const new_size, size_t const align)
{
    (void)ctx;
    (void)ptr;
    (void)old_size;
    (void)new_size;
    (void)align;
    size_t req = new_size;
    if (req == 0ULL)
    {
        req = 1ULL;
    }
    return realloc(ptr, req);
}

TNC_UNUSED static void tnc_m5__heap_free_impl(void * const ctx, void * const ptr, size_t const old_size, size_t const align)
{
    (void)ctx;
    (void)ptr;
    (void)old_size;
    (void)align;
    if (ptr != NULL)
    {
        free(ptr);
    }
}

TNC_UNUSED static tnc_m5__Allocator tnc_m5__heap_allocator(void)
{
    return (tnc_m5__Allocator){ .ctx = NULL, .alloc_fn = tnc_m5__heap_alloc_impl, .realloc_fn = tnc_m5__heap_realloc_impl, .free_fn = tnc_m5__heap_free_impl };
}

TNC_UNUSED static tnc_m4__String tnc_a4__String__init_in(tnc_m5__Allocator const alloc)
{
    (void)alloc;
    return (tnc_m4__String){ .data = NULL, .count = 0ULL, .capacity = 0ULL, .alloc = alloc };
}

TNC_UNUSED static tnc_m4__String tnc_a4__String__with_capacity_in(tnc_m5__Allocator const alloc, size_t const cap)
{
    (void)alloc;
    (void)cap;
    if (cap == 0ULL)
    {
        return tnc_a4__String__init_in(alloc);
    }
    void * const raw = tnc_a5__Allocator__alloc(alloc, tinoc_add_usize(cap, 1ULL), 1ULL);
    uint8_t * const buf = (uint8_t *)(raw);
    buf[0] = 0U;
    return (tnc_m4__String){ .data = buf, .count = 0ULL, .capacity = cap, .alloc = alloc };
}

TNC_UNUSED static tnc_m4__String tnc_a4__String__with_capacity(size_t const cap)
{
    (void)cap;
    return tnc_a4__String__with_capacity_in(tnc_m5__heap_allocator(), cap);
}

TNC_UNUSED static void tnc_a4__String__deinit(tnc_m4__String * const s)
{
    (void)s;
    if ((*s).data != NULL)
    {
        tnc_a5__Allocator__free((*s).alloc, (void *)((*s).data), tinoc_add_usize((*s).capacity, 1ULL), 1ULL);
    }
    (*s).data = NULL;
    (*s).count = 0ULL;
    (*s).capacity = 0ULL;
}

TNC_UNUSED static void tnc_a4__String__reserve(tnc_m4__String * const s, size_t const extra)
{
    (void)s;
    (void)extra;
    size_t const needed = tinoc_add_usize((*s).count, extra);
    if (needed <= (*s).capacity)
    {
        return;
    }
    size_t new_cap = tinoc_mul_usize((*s).capacity, 2ULL);
    if (new_cap < 16ULL)
    {
        new_cap = 16ULL;
    }
    if (new_cap < needed)
    {
        new_cap = needed;
    }
    size_t old_bytes = 0ULL;
    if ((*s).data != NULL)
    {
        old_bytes = tinoc_add_usize((*s).capacity, 1ULL);
    }
    void * const raw = tnc_a5__Allocator__realloc((*s).alloc, (void *)((*s).data), old_bytes, tinoc_add_usize(new_cap, 1ULL), 1ULL);
    (*s).data = (uint8_t *)(raw);
    (*s).data[(*s).count] = 0U;
    (*s).capacity = new_cap;
}

TNC_UNUSED static str_t tnc_a4__String__as_str(tnc_m4__String const * const s)
{
    (void)s;
    if ((*s).count == 0ULL)
    {
        return (str_t){ .ptr = (const uint8_t *)"", .len = 0 };
    }
    return ((union { tnc_slice_5 s; str_t d; }){ .s = tinoc_mk_tnc_slice_5((*s).data, ((size_t)-1), tinoc_bound_s((int64_t)(0)), (size_t)((*s).count)) }).d;
}

TNC_UNUSED static void tnc_a4__String__push_byte(tnc_m4__String * const s, uint8_t const b)
{
    (void)s;
    (void)b;
    tnc_a4__String__reserve(s, 1ULL);
    (*s).data[(*s).count] = b;
    (*s).count = tinoc_add_usize((*s).count, 1ULL);
    (*s).data[(*s).count] = 0U;
}

TNC_UNUSED static void tnc_a4__String__push_str(tnc_m4__String * const s, str_t const text)
{
    (void)s;
    (void)text;
    if (text.len == 0ULL)
    {
        return;
    }
    tnc_a4__String__reserve(s, text.len);
    size_t i = 0ULL;
    while (i < text.len)
    {
        (*s).data[tinoc_add_usize((*s).count, i)] = text.ptr[i];
        i = tinoc_add_usize(i, 1ULL);
    }
    (*s).count = tinoc_add_usize((*s).count, text.len);
    (*s).data[(*s).count] = 0U;
}

TNC_UNUSED static size_t tnc_m8__write_until_placeholder(tnc_m4__String * const out, str_t const tmpl, size_t const start, bool * const found)
{
    (void)out;
    (void)tmpl;
    (void)start;
    (void)found;
    size_t i = start;
    while (i < tmpl.len)
    {
        uint8_t const b = tmpl.ptr[i];
        if (b == 123U)
        {
            if ((tinoc_add_usize(i, 1ULL) < tmpl.len) && (tmpl.ptr[tinoc_add_usize(i, 1ULL)] == 123U))
            {
                tnc_a4__String__push_byte(out, 123U);
                i = tinoc_add_usize(i, 2ULL);
                continue;
            }
            if ((tinoc_add_usize(i, 1ULL) < tmpl.len) && (tmpl.ptr[tinoc_add_usize(i, 1ULL)] == 125U))
            {
                *found = true;
                return tinoc_add_usize(i, 2ULL);
            }
        }
        else if (b == 125U)
        {
            if ((tinoc_add_usize(i, 1ULL) < tmpl.len) && (tmpl.ptr[tinoc_add_usize(i, 1ULL)] == 125U))
            {
                tnc_a4__String__push_byte(out, 125U);
                i = tinoc_add_usize(i, 2ULL);
                continue;
            }
        }
        tnc_a4__String__push_byte(out, b);
        i = tinoc_add_usize(i, 1ULL);
    }
    *found = false;
    return tmpl.len;
}

TNC_UNUSED static void tnc_m8__write_template_tail(tnc_m4__String * const out, str_t const tmpl, size_t const start)
{
    (void)out;
    (void)tmpl;
    (void)start;
    size_t i = start;
    while (i < tmpl.len)
    {
        uint8_t const b = tmpl.ptr[i];
        if ((((b == 123U) || (b == 125U)) && (tinoc_add_usize(i, 1ULL) < tmpl.len)) && (tmpl.ptr[tinoc_add_usize(i, 1ULL)] == b))
        {
            tnc_a4__String__push_byte(out, b);
            i = tinoc_add_usize(i, 2ULL);
            continue;
        }
        tnc_a4__String__push_byte(out, b);
        i = tinoc_add_usize(i, 1ULL);
    }
}

TNC_UNUSED static tnc_res_16 tnc_m2__write_all(int32_t const fd, tnc_slice_5 const data)
{
    (void)fd;
    (void)data;
    if (fd < 0)
    {
        return tnc_m2__IoErr_InvalidFd;
    }
    size_t offset = 0ULL;
    while (offset < data.len)
    {
        ptrdiff_t const n = write(fd, (void const *)(&(*tinoc_at_u_tnc_slice_5(data, (uint64_t)(offset)))), tinoc_sub_usize(data.len, offset));
        if (n <= 0LL)
        {
            return tnc_m2__IoErr_WriteFailed;
        }
        offset = tinoc_add_usize(offset, (size_t)(n));
    }
    return (tnc_res_16)0;
}

TNC_UNUSED static tnc_res_16 tnc_m2__write_str(int32_t const fd, str_t const s)
{
    (void)fd;
    (void)s;
    if (s.len == 0ULL)
    {
        if (fd < 0)
        {
            return tnc_m2__IoErr_InvalidFd;
        }
        return (tnc_res_16)0;
    }
    return tnc_m2__write_all(fd, tinoc_mk_tnc_slice_5(s.ptr, ((size_t)-1), tinoc_bound_s((int64_t)(0)), (size_t)(s.len)));
}

int main(void)
{
    tnc_m2__printlnf__P1_str((str_t){ .ptr = (const uint8_t *)"Hello, {}!", .len = 10 }, (str_t){ .ptr = (const uint8_t *)"Tinoc", .len = 5 });
    return 0;
}

TNC_UNUSED static void tnc_m8__format_into__str(tnc_m4__String * const out, str_t const val)
{
    (void)out;
    (void)val;
    {
        tnc_a4__String__push_str(out, val);
    }
}

TNC_UNUSED static void tnc_m8__formatf_into__P1_str(tnc_m4__String * const out, str_t const tmpl, str_t const __pack_0)
{
    (void)out;
    (void)tmpl;
    (void)__pack_0;
    size_t pos = 0ULL;
    {
        {
            bool found = false;
            pos = tnc_m8__write_until_placeholder(out, tmpl, pos, &found);
            if (found)
            {
                tnc_m8__format_into__str(out, __pack_0);
            }
        }
    }
    if (pos < tmpl.len)
    {
        tnc_m8__write_template_tail(out, tmpl, pos);
    }
}

TNC_UNUSED static tnc_m4__String tnc_m8__format__P1_str(str_t const tmpl, str_t const __pack_0)
{
    (void)tmpl;
    (void)__pack_0;
    tnc_m4__String out = tnc_a4__String__with_capacity(tinoc_add_usize(tmpl.len, tinoc_mul_usize(1ULL, 12ULL)));
    tnc_m8__formatf_into__P1_str(&out, tmpl, __pack_0);
    return out;
}

TNC_UNUSED static void tnc_m2__fprintlnf__P1_str(int32_t const fd, str_t const tmpl, str_t const __pack_0)
{
    (void)fd;
    (void)tmpl;
    (void)__pack_0;
    tnc_m4__String s = tnc_m8__format__P1_str(tmpl, __pack_0);
    tnc_a4__String__push_byte(&s, 10U);
    tnc_res_16 _tnc_res_1 = tnc_m2__write_str(fd, tnc_a4__String__as_str(&s));
    if (_tnc_res_1 != 0)
    {
    }
    tnc_a4__String__deinit(&s);
}

TNC_UNUSED static void tnc_m2__printlnf__P1_str(str_t const tmpl, str_t const __pack_0)
{
    (void)tmpl;
    (void)__pack_0;
    tnc_m2__fprintlnf__P1_str(tnc_m2__STDOUT_FD, tmpl, __pack_0);
}
