/* meshslim <level2> <level2.resS> <table>: slimmer vertices for level2's static-batch meshes (the setup's
 * pre_convert hook; table: tools/meshslim_table.py, which documents the two layouts and the line format).
 * Each mesh's vertices are rewritten in place in level2.resS (the tangent dropped, the second UV set as
 * half floats), then its channel table and stream size in level2. Every line is checked before anything
 * changes: the old bytes (or the new ones: that mesh is done already, skipped); any other content and
 * nothing is changed (exit 1). Static aarch64 musl, built by port.toml's [build] like bytepatch. */
#include <errno.h>
#include <fcntl.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

#define MAXL 64
typedef struct {
    char lay;
    long long co, zo, ro;
    unsigned char ob[64], nb[64];
    size_t blen;
    uint32_t osz, nsz, n;
    int done;
} line_t;

static int hex(const char *s, unsigned char *o, size_t max, size_t *len) {
    size_t l = strlen(s);
    if (l % 2 || l / 2 > max) return -1;
    for (size_t i = 0; i < l / 2; i++) {
        unsigned v;
        if (sscanf(s + 2 * i, "%2x", &v) != 1) return -1;
        o[i] = (unsigned char)v;
    }
    *len = l / 2;
    return 0;
}

static int rd(int fd, long long off, void *b, size_t n) { return pread(fd, b, n, off) == (ssize_t)n ? 0 : -1; }
static int wr(int fd, long long off, const void *b, size_t n) { return pwrite(fd, b, n, off) == (ssize_t)n ? 0 : -1; }

/* float -> IEEE half, round to nearest even (the values here are small, normal halves) */
static uint16_t f2h(float f) {
    uint32_t x; memcpy(&x, &f, 4);
    uint32_t s = (x >> 16) & 0x8000, e = (x >> 23) & 0xff, m = x & 0x7fffff;
    if (e == 0xff) return (uint16_t)(s | 0x7c00 | (m ? 0x200 : 0));
    int ne = (int)e - 127 + 15;
    if (ne >= 31) return (uint16_t)(s | 0x7c00);
    if (ne <= 0) {
        if (ne < -10) return (uint16_t)s;
        m |= 0x800000;
        uint32_t sh = (uint32_t)(14 - ne), h = m >> sh, r = m & ((1u << sh) - 1), half = 1u << (sh - 1);
        if (r > half || (r == half && (h & 1))) h++;
        return (uint16_t)(s | h);
    }
    uint32_t h = s | ((uint32_t)ne << 10) | (m >> 13), r = m & 0x1fff;
    if (r > 0x1000 || (r == 0x1000 && (h & 1))) h++;
    return (uint16_t)h;
}

int main(int argc, char **argv) {
    if (argc != 4) { fprintf(stderr, "usage: meshslim <level2> <level2.resS> <table>\n"); return 2; }
    FILE *t = fopen(argv[3], "r");
    if (!t) { fprintf(stderr, "meshslim: %s: %s\n", argv[3], strerror(errno)); return 1; }
    int l2 = open(argv[1], O_RDWR), rs = open(argv[2], O_RDWR);
    if (l2 < 0 || rs < 0) { fprintf(stderr, "meshslim: cannot open the data files: %s\n", strerror(errno)); return 1; }
    static line_t L[MAXL];
    int nl = 0, todo = 0;
    char lay[4], oh[160], nh[160];
    long long co, zo, ro;
    unsigned osz, nsz, n;
    while (fscanf(t, "%3s %lld %159s %159s %lld %u %u %lld %u", lay, &co, oh, nh, &zo, &osz, &nsz, &ro, &n) == 9) {
        if (nl == MAXL) { fprintf(stderr, "meshslim: table too long\n"); return 1; }
        line_t *p = &L[nl];
        size_t a, b;
        if ((lay[0] != 'A' && lay[0] != 'B') || hex(oh, p->ob, 64, &a) || hex(nh, p->nb, 64, &b) || a != b) {
            fprintf(stderr, "meshslim: bad table line %d\n", nl + 1); return 1;
        }
        p->lay = lay[0]; p->co = co; p->zo = zo; p->ro = ro; p->blen = a; p->osz = osz; p->nsz = nsz; p->n = n;
        if (osz != n * (p->lay == 'A' ? 44u : 36u) || nsz != n * (p->lay == 'A' ? 32u : 28u)) {
            fprintf(stderr, "meshslim: table line %d: sizes do not match its layout\n", nl + 1); return 1;
        }
        unsigned char cur[64]; uint32_t sz;
        if (rd(l2, co, cur, a) || rd(l2, zo, &sz, 4)) { fprintf(stderr, "meshslim: level2 is too short (line %d)\n", nl + 1); return 1; }
        if (!memcmp(cur, p->ob, a) && sz == osz) todo++;
        else if (!memcmp(cur, p->nb, a) && sz == nsz) p->done = 1;
        else { fprintf(stderr, "meshslim: level2 is not the one this port knows (mesh %d): nothing changed\n", nl + 1); return 1; }
        nl++;
    }
    fclose(t);
    if (!nl) { fprintf(stderr, "meshslim: empty table\n"); return 1; }
    unsigned long long before = 0, after = 0;
    for (int i = 0; i < nl; i++) {
        line_t *p = &L[i];
        before += p->osz; after += p->nsz;
        if (p->done) continue;
        unsigned char *in = malloc(p->osz), *out = malloc(p->nsz);
        if (!in || !out) { fprintf(stderr, "meshslim: out of memory\n"); return 1; }
        if (rd(rs, p->ro, in, p->osz)) { fprintf(stderr, "meshslim: level2.resS is too short (mesh %d)\n", i + 1); return 1; }
        unsigned so = p->lay == 'A' ? 44 : 36, sn = p->lay == 'A' ? 32 : 28;
        for (uint32_t v = 0; v < p->n; v++) {
            const unsigned char *a = in + (size_t)v * so;
            unsigned char *b = out + (size_t)v * sn;
            memcpy(b, a, 20);           /* position f32x3, normal f16x4 */
            memcpy(b + 20, a + 28, 8);  /* color unorm8x4, uv0 f16x2 (the tangent at 20..27 dropped) */
            if (p->lay == 'A') {        /* uv1 f32x2 -> f16x2 */
                float u, w; memcpy(&u, a + 36, 4); memcpy(&w, a + 40, 4);
                uint16_t h[2] = { f2h(u), f2h(w) }; memcpy(b + 28, h, 4);
            }
        }
        uint32_t nsz32 = p->nsz;
        if (wr(rs, p->ro, out, p->nsz) || wr(l2, p->co, p->nb, p->blen) || wr(l2, p->zo, &nsz32, 4)) {
            fprintf(stderr, "meshslim: write failed (mesh %d): %s\n", i + 1, strerror(errno)); return 1;
        }
        free(in); free(out);
    }
    if (fsync(rs) || fsync(l2)) { fprintf(stderr, "meshslim: sync failed: %s\n", strerror(errno)); return 1; }
    printf("meshslim: %d meshes (%d done already): vertices %.1f -> %.1f MB\n", nl, nl - todo,
           before / 1048576.0, after / 1048576.0);
    return 0;
}
