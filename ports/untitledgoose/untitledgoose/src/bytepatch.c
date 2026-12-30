/* bytepatch <file> <before-hex> <after-hex>: replaces the one occurrence of a byte pattern in a file
 * with another of the same length, in place. Exit 0 when it patched, or when the file already holds
 * the after pattern exactly once and the before pattern nowhere (a setup run again); exit 1 (nothing
 * written) when the before pattern is missing or ambiguous, so a different game build is never
 * changed blindly. Built static for aarch64 (musl) by the port's [build]. License: 0BSD. */
#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <unistd.h>

static size_t unhex(const char *s, unsigned char **out)
{
    size_t n = 0, cap = strlen(s) / 2 + 1;
    unsigned char *b = malloc(cap);
    int hi = -1;
    for (; *s; s++) {
        int v;
        if (*s >= '0' && *s <= '9') v = *s - '0';
        else if (*s >= 'a' && *s <= 'f') v = *s - 'a' + 10;
        else if (*s >= 'A' && *s <= 'F') v = *s - 'A' + 10;
        else if (*s == ' ' || *s == ':') continue;
        else { fprintf(stderr, "bytepatch: bad hex character '%c'\n", *s); exit(1); }
        if (hi < 0) hi = v; else { b[n++] = (unsigned char)(hi << 4 | v); hi = -1; }
    }
    if (hi >= 0) { fprintf(stderr, "bytepatch: odd number of hex digits\n"); exit(1); }
    *out = b;
    return n;
}

static size_t count(const unsigned char *d, size_t len, const unsigned char *p, size_t n, size_t *first)
{
    size_t c = 0, off = 0;
    const unsigned char *hit;
    while (off + n <= len && (hit = memmem(d + off, len - off, p, n))) {
        if (c++ == 0) *first = (size_t)(hit - d);
        off = (size_t)(hit - d) + 1;
    }
    return c;
}

int main(int argc, char **argv)
{
    if (argc != 4) { fprintf(stderr, "usage: bytepatch <file> <before-hex> <after-hex>\n"); return 1; }
    unsigned char *before, *after;
    size_t nb = unhex(argv[2], &before), na = unhex(argv[3], &after);
    if (nb == 0 || nb != na) { fprintf(stderr, "bytepatch: the patterns must be the same, non-zero length\n"); return 1; }
    int fd = open(argv[1], O_RDWR);
    if (fd < 0) { perror(argv[1]); return 1; }
    struct stat st;
    if (fstat(fd, &st) != 0 || st.st_size <= 0) { fprintf(stderr, "bytepatch: %s: empty or unreadable\n", argv[1]); return 1; }
    size_t len = (size_t)st.st_size;
    unsigned char *d = mmap(NULL, len, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
    if (d == MAP_FAILED) { perror("mmap"); return 1; }
    size_t at_b = 0, at_a = 0;
    size_t cb = count(d, len, before, nb, &at_b), ca = count(d, len, after, na, &at_a);
    int rc = 1;
    if (cb == 1 && ca == 0) {
        memcpy(d + at_b, after, na);
        if (msync(d, len, MS_SYNC) != 0) perror("msync");
        else { printf("bytepatch: %s: patched %zu bytes at %zu\n", argv[1], na, at_b); rc = 0; }
    } else if (cb == 0 && ca == 1) {
        printf("bytepatch: %s: already patched (at %zu)\n", argv[1], at_a);
        rc = 0;
    } else {
        fprintf(stderr, "bytepatch: %s: before pattern found %zu times, after pattern %zu times: not changed\n",
                argv[1], cb, ca);
    }
    munmap(d, len);
    close(fd);
    return rc;
}
