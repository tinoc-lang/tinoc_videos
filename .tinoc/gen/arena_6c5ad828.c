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

typedef int32_t tnc_m2__MemErr;
#define tnc_m2__MemErr_OutOfMemory ((tnc_m2__MemErr)1LL)
#define tnc_m2__MemErr_InvalidAlign ((tnc_m2__MemErr)2LL)
#define tnc_m2__MemErr_Overflow ((tnc_m2__MemErr)3LL)
#define tnc_m2__MemErr_BufferTooSmall ((tnc_m2__MemErr)4LL)

typedef struct tnc_m2__Arena tnc_m2__Arena;
typedef struct tnc_m2__ArenaTemp tnc_m2__ArenaTemp;
typedef struct tnc_m2__Allocator tnc_m2__Allocator;
typedef struct tnc_m2__FixedBufferAllocator tnc_m2__FixedBufferAllocator;
typedef struct tnc_m2__PoolNode tnc_m2__PoolNode;
typedef struct tnc_m2__PoolAllocator tnc_m2__PoolAllocator;
typedef struct tnc_m2__TrackingAllocator tnc_m2__TrackingAllocator;

typedef struct tnc_slice_4 tnc_slice_4;
typedef struct tnc_slice_5 tnc_slice_5;
typedef struct tnc_res_6 tnc_res_6;
typedef struct tnc_res_7 tnc_res_7;
typedef struct tnc_res_8 tnc_res_8;
typedef struct tnc_arr_9 tnc_arr_9;
typedef struct tnc_arr_10 tnc_arr_10;
typedef struct tnc_arr_11 tnc_arr_11;
typedef struct tnc_arr_12 tnc_arr_12;
typedef struct tnc_arr_13 tnc_arr_13;
typedef struct tnc_arr_14 tnc_arr_14;
typedef struct tnc_arr_15 tnc_arr_15;
typedef struct tnc_arr_16 tnc_arr_16;
typedef struct tnc_arr_17 tnc_arr_17;
typedef struct tnc_slice_18 tnc_slice_18;
typedef struct tnc_slice_19 tnc_slice_19;
typedef struct tnc_arr_20 tnc_arr_20;
typedef struct tnc_slice_21 tnc_slice_21;
typedef struct tnc_res_22 tnc_res_22;
typedef struct tnc_arr_23 tnc_arr_23;
typedef struct tnc_res_24 tnc_res_24;

typedef void * (*tnc_fn_1)(void *, size_t, size_t);
typedef void * (*tnc_fn_2)(void *, void *, size_t, size_t, size_t);
typedef void (*tnc_fn_3)(void *, void *, size_t, size_t);

struct tnc_slice_4 { uint8_t *ptr; size_t len; };
struct tnc_slice_5 { uint8_t const *ptr; size_t len; };
struct tnc_slice_18 { int32_t *ptr; size_t len; };
struct tnc_slice_19 { uint64_t *ptr; size_t len; };
struct tnc_slice_21 { int32_t const *ptr; size_t len; };

struct tnc_m2__Arena
{
    uint8_t * base;
    size_t cap;
    size_t offset;
    size_t last_offset;
    bool owns_backing;
};

struct tnc_m2__ArenaTemp
{
    tnc_m2__Arena * arena;
    size_t saved_offset;
    size_t saved_last_offset;
};

struct tnc_m2__Allocator
{
    void * ctx;
    tnc_fn_1 alloc_fn;
    tnc_fn_2 realloc_fn;
    tnc_fn_3 free_fn;
};

struct tnc_m2__FixedBufferAllocator
{
    tnc_slice_4 buf;
    size_t offset;
    size_t last_offset;
};

struct tnc_m2__PoolNode
{
    tnc_m2__PoolNode * next;
};

struct tnc_m2__PoolAllocator
{
    tnc_slice_4 buf;
    size_t stride;
    size_t total;
    size_t used;
    tnc_m2__PoolNode * free_head;
};

struct tnc_m2__TrackingAllocator
{
    tnc_m2__Allocator parent;
    size_t alloc_count;
    size_t free_count;
    size_t realloc_count;
    size_t live_bytes;
    size_t peak_bytes;
    size_t total_bytes;
};

struct tnc_res_6 { bool is_err; union { tnc_m2__Arena ok; tnc_m2__MemErr err; }; };
struct tnc_res_7 { bool is_err; union { void * ok; tnc_m2__MemErr err; }; };
struct tnc_res_8 { bool is_err; union { tnc_slice_4 ok; tnc_m2__MemErr err; }; };
struct tnc_arr_9 { uint8_t data[4]; };
struct tnc_arr_10 { uint8_t data[2]; };
struct tnc_arr_11 { uint8_t data[6]; };
struct tnc_arr_12 { uint8_t data[3]; };
struct tnc_arr_13 { uint8_t data[5]; };
struct tnc_arr_14 { uint8_t data[128]; };
struct tnc_arr_15 { uint8_t data[64]; };
struct tnc_arr_16 { uint8_t data[32]; };
struct tnc_arr_17 { uint8_t data[256]; };
struct tnc_arr_20 { int32_t data[4]; };
struct tnc_res_22 { bool is_err; union { tnc_slice_18 ok; tnc_m2__MemErr err; }; };
struct tnc_arr_23 { uint8_t data[16]; };
struct tnc_res_24 { bool is_err; union { int64_t * ok; tnc_m2__MemErr err; }; };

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
TNC_UNUSED static inline tnc_slice_18 tinoc_mk_tnc_slice_18(int32_t *ptr, size_t len, size_t lo, size_t hi) {
    if (hi > len) hi = len;
    if (lo > hi) lo = hi;
    return (tnc_slice_18){ .ptr = lo ? ptr + lo : ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_18 tinoc_slice_tnc_slice_18(tnc_slice_18 s, size_t lo, size_t hi) {
    if (hi > s.len) hi = s.len;
    if (lo > hi) lo = hi;
    return (tnc_slice_18){ .ptr = lo ? s.ptr + lo : s.ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_18 tinoc_tail_tnc_slice_18(tnc_slice_18 s, size_t lo) {
    if (lo > s.len) lo = s.len;
    return (tnc_slice_18){ .ptr = lo ? s.ptr + lo : s.ptr, .len = s.len - lo };
}
TNC_UNUSED static inline int32_t *tinoc_at_s_tnc_slice_18(tnc_slice_18 s, int64_t idx) { return s.ptr + tinoc_idx_s(idx, s.len); }
TNC_UNUSED static inline int32_t *tinoc_at_u_tnc_slice_18(tnc_slice_18 s, uint64_t idx) { return s.ptr + tinoc_idx_u(idx, s.len); }
TNC_UNUSED static inline tnc_slice_21 tinoc_ro_tnc_slice_18(tnc_slice_18 s) { return (tnc_slice_21){ .ptr = s.ptr, .len = s.len }; }
TNC_UNUSED static inline tnc_slice_19 tinoc_mk_tnc_slice_19(uint64_t *ptr, size_t len, size_t lo, size_t hi) {
    if (hi > len) hi = len;
    if (lo > hi) lo = hi;
    return (tnc_slice_19){ .ptr = lo ? ptr + lo : ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_19 tinoc_slice_tnc_slice_19(tnc_slice_19 s, size_t lo, size_t hi) {
    if (hi > s.len) hi = s.len;
    if (lo > hi) lo = hi;
    return (tnc_slice_19){ .ptr = lo ? s.ptr + lo : s.ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_19 tinoc_tail_tnc_slice_19(tnc_slice_19 s, size_t lo) {
    if (lo > s.len) lo = s.len;
    return (tnc_slice_19){ .ptr = lo ? s.ptr + lo : s.ptr, .len = s.len - lo };
}
TNC_UNUSED static inline uint64_t *tinoc_at_s_tnc_slice_19(tnc_slice_19 s, int64_t idx) { return s.ptr + tinoc_idx_s(idx, s.len); }
TNC_UNUSED static inline uint64_t *tinoc_at_u_tnc_slice_19(tnc_slice_19 s, uint64_t idx) { return s.ptr + tinoc_idx_u(idx, s.len); }
TNC_UNUSED static inline tnc_slice_21 tinoc_mk_tnc_slice_21(int32_t const *ptr, size_t len, size_t lo, size_t hi) {
    if (hi > len) hi = len;
    if (lo > hi) lo = hi;
    return (tnc_slice_21){ .ptr = lo ? ptr + lo : ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_21 tinoc_slice_tnc_slice_21(tnc_slice_21 s, size_t lo, size_t hi) {
    if (hi > s.len) hi = s.len;
    if (lo > hi) lo = hi;
    return (tnc_slice_21){ .ptr = lo ? s.ptr + lo : s.ptr, .len = hi - lo };
}
TNC_UNUSED static inline tnc_slice_21 tinoc_tail_tnc_slice_21(tnc_slice_21 s, size_t lo) {
    if (lo > s.len) lo = s.len;
    return (tnc_slice_21){ .ptr = lo ? s.ptr + lo : s.ptr, .len = s.len - lo };
}
TNC_UNUSED static inline int32_t const *tinoc_at_s_tnc_slice_21(tnc_slice_21 s, int64_t idx) { return s.ptr + tinoc_idx_s(idx, s.len); }
TNC_UNUSED static inline int32_t const *tinoc_at_u_tnc_slice_21(tnc_slice_21 s, uint64_t idx) { return s.ptr + tinoc_idx_u(idx, s.len); }

TNC_UNUSED static inline str_t tinoc_enum_name_tnc_m2__MemErr(tnc_m2__MemErr e)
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

TNC_UNUSED static inline str_t tinoc_err_name_tnc_m2__MemErr(tnc_m2__MemErr e)
{
    return tinoc_enum_name_tnc_m2__MemErr(e);
}

static size_t const tnc_m2__DEFAULT_ALIGN = 16ULL;
static size_t const tnc_m2__USIZE_MAX = ~((size_t)(0));

int main(void)
{
    return 0;
}
