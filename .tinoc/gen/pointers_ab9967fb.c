#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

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

TNC_UNUSED static inline int32_t tinoc_add_i32(int32_t a, int32_t b) { return (int32_t)((uint32_t)(uint32_t)a + (uint32_t)(uint32_t)b); }
TNC_UNUSED static inline void tinoc_add_assign_i32(int32_t *a, int32_t b) { *a = tinoc_add_i32(*a, b); }

int main(void)
{
    int32_t score = 50;
    int32_t * const r = &score;
    tinoc_add_assign_i32(&(*r), 10);
    int32_t const * const p = &score;
    return 0;
}
