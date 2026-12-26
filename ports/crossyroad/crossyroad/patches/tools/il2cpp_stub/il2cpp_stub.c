/*
 * il2cpp_stub: turn named IL2CPP methods into no-ops in a game's own libil2cpp.so (arm64).
 *
 *   il2cpp_stub [--check] <libil2cpp.so> <base.apk | global-metadata.dat> <Image.dll> \
 *               <Namespace.Class> <Method[:false|:true][?]>...
 *
 * Methods are found by name, not by offset: the class and its methods in global-metadata.dat
 * (versions 38 - 103), their tokens in the image's code generation module in libil2cpp.so
 * (found through its module name and the library's R_AARCH64_RELATIVE relocations, or the in-place
 * pointers of a RELR or prelinked library). So a newer build of the same game is patched the same
 * way without new offsets. Each method's first instructions become
 *   Method        ret
 *   Method:false  mov w0, #0 ; ret
 *   Method:true   mov w0, #1 ; ret
 * A trailing ? makes a method optional (skipped when the build has no such method).
 *
 * The library is written to <lib>.stub-tmp, synced and renamed over the original, so a power cut
 * leaves the old or the new library, never half of one. Methods stubbed already are left alone:
 * running it twice changes nothing. --check reports and writes nothing.
 * Exit status: 0 done (or nothing to do), 1 the build does not match (nothing written), 2 usage,
 * 3 the build has no such class or image at all (nothing written).
 *
 * Inflate: tinf by Joergen Ibsen (zlib licence, LICENSE.tinf.txt).
 */
#define _GNU_SOURCE
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <fcntl.h>
#include <sys/stat.h>
#include "tinf.h"

#define META_PATH "assets/bin/Data/Managed/Metadata/global-metadata.dat"
#define MAX_METHODS 64

static const char *prog = "il2cpp_stub";

static void die(const char *fmt, const char *a) {
    fprintf(stderr, "%s: ", prog);
    fprintf(stderr, fmt, a);
    fputc('\n', stderr);
    exit(1);
}

/* exit 3: the build has no such class or image at all (e.g. a version without Firebase) */
static void absent(const char *fmt, const char *a) {
    fprintf(stderr, "%s: ", prog);
    fprintf(stderr, fmt, a);
    fputc('\n', stderr);
    exit(3);
}

static uint16_t rd16(const uint8_t *p) { return (uint16_t)(p[0] | p[1] << 8); }
static uint32_t rd32(const uint8_t *p) { return (uint32_t)p[0] | (uint32_t)p[1] << 8 | (uint32_t)p[2] << 16 | (uint32_t)p[3] << 24; }
static uint64_t rd64(const uint8_t *p) { return (uint64_t)rd32(p) | (uint64_t)rd32(p + 4) << 32; }
static void wr32(uint8_t *p, uint32_t v) { p[0] = v; p[1] = v >> 8; p[2] = v >> 16; p[3] = v >> 24; }

static uint8_t *slurp(const char *path, size_t *len) {
    int fd = open(path, O_RDONLY);
    if (fd < 0) die("cannot open %s", path);
    struct stat st;
    if (fstat(fd, &st) < 0) die("cannot read %s", path);
    uint8_t *b = malloc(st.st_size ? st.st_size : 1);
    if (!b) die("not enough memory for %s", path);
    size_t got = 0;
    while (got < (size_t)st.st_size) {
        ssize_t r = read(fd, b + got, st.st_size - got);
        if (r <= 0) die("cannot read %s", path);
        got += r;
    }
    close(fd);
    *len = got;
    return b;
}

/* ---- global-metadata.dat out of the APK (stored or deflated) ---- */
static uint8_t *zip_entry(const uint8_t *z, size_t zl, const char *name, size_t *outl) {
    size_t nl = strlen(name);
    if (zl < 22) return NULL;
    size_t e = zl - 22, stop = zl > 65557 ? zl - 65557 : 0;
    while (rd32(z + e) != 0x06054b50) { if (e == stop) return NULL; e--; }
    uint32_t cd = rd32(z + e + 16), n = rd16(z + e + 10);
    if (cd == 0xffffffff) die("%s: a ZIP64 package is not supported", "the APK");
    for (uint32_t i = 0; i < n && cd + 46 <= zl; i++) {
        const uint8_t *c = z + cd;
        if (rd32(c) != 0x02014b50) break;
        uint16_t method = rd16(c + 10), fnl = rd16(c + 28), xl = rd16(c + 30), cl = rd16(c + 32);
        uint32_t crc = rd32(c + 16), csz = rd32(c + 20), usz = rd32(c + 24), lho = rd32(c + 42);
        if (fnl == nl && !memcmp(c + 46, name, nl)) {
            if ((size_t)lho + 30 > zl || rd32(z + lho) != 0x04034b50) return NULL;
            size_t data = lho + 30 + rd16(z + lho + 26) + rd16(z + lho + 28);
            if (data + csz > zl) return NULL;
            uint8_t *out = malloc(usz ? usz : 1);
            if (!out) die("not enough memory for %s", name);
            if (method == 0) {
                if (csz != usz) return NULL;
                memcpy(out, z + data, usz);
            } else if (method == 8) {
                unsigned int dl = usz;
                if (tinf_uncompress(out, &dl, z + data, csz) != TINF_OK || dl != usz) die("%s: cannot inflate it", name);
            } else die("%s: unknown compression", name);
            if (tinf_crc32(out, usz) != crc) die("%s: CRC mismatch (a damaged APK?)", name);
            *outl = usz;
            return out;
        }
        cd += 46 + fnl + xl + cl;
    }
    return NULL;
}

/* ---- metadata: the class's methods and their tokens ---- */
typedef struct { const uint8_t *b; size_t l; uint32_t ver; } Meta;

static void sec(const Meta *m, int i, uint32_t *off, uint32_t *size, uint32_t *cnt) {
    const uint8_t *h = m->b + 8 + i * 12;
    *off = rd32(h); *size = rd32(h + 4); *cnt = rd32(h + 8);
    if ((size_t)*off + *size > m->l) die("%s: a section runs past the file's end", "global-metadata.dat");
}

static const char *mstr(const Meta *m, uint32_t idx) {
    uint32_t o, s, c;
    sec(m, 2, &o, &s, &c);
    if (idx >= s) return "";
    return (const char *)m->b + o + idx; /* the string section is NUL-terminated */
}

typedef struct { const char *name; uint32_t token; } MethodDef;

/* fills defs with the class's methods; returns how many */
static int class_methods(const Meta *m, const char *ns, const char *cls, MethodDef *defs, int max) {
    uint32_t to, ts, tc, mo, ms, mc;
    sec(m, 19, &to, &ts, &tc); /* typeDefinitions */
    sec(m, 5, &mo, &ms, &mc);  /* methods */
    if (!tc || !mc) die("%s: no types or methods", "global-metadata.dat");
    uint32_t tst = ts / tc, mst = ms / mc;
    if (tst < 64 || mst < 16) die("%s: unexpected record sizes", "global-metadata.dat");
    int found = 0, n = 0;
    for (uint32_t t = 0; t < tc; t++) {
        const uint8_t *td = m->b + to + (size_t)t * tst;
        if (strcmp(mstr(m, rd32(td)), cls) || strcmp(mstr(m, rd32(td + 4)), ns)) continue;
        if (found++) die("%s: the class name is not unique", cls);
        /* v38 - v103: the type definition ends ..., firstMethodIdx (int32) and five more int32 indices,
           eight uint16 counts (methodCount first), bitfield, token */
        uint32_t first = rd32(td + tst - 52), count = rd16(td + tst - 24);
        if ((uint64_t)first + count > mc) die("%s: method range outside the method table", cls);
        for (uint32_t i = first; i < first + count && n < max; i++) {
            const uint8_t *md = m->b + mo + (size_t)i * mst;
            defs[n].name = mstr(m, rd32(md));
            defs[n].token = rd32(md + mst - 12);
            if ((defs[n].token >> 24) != 0x06) die("%s: a method token is not a MethodDef (unsupported metadata layout)", cls);
            n++;
        }
    }
    if (!found) absent("class %s is not in this build", cls);
    return n;
}

/* ---- the ELF: where pointers in its data point ---- */
typedef struct { uint64_t va, off, fsz; uint32_t flags; } Seg;
typedef struct { uint64_t at, to; } Rel;

static uint8_t *lib; static size_t libl;
static Seg segs[16]; static int nsegs;
static Rel *rels; static size_t nrels;

static int64_t v2o(uint64_t va) {
    for (int i = 0; i < nsegs; i++)
        if (va >= segs[i].va && va < segs[i].va + segs[i].fsz) return (int64_t)(va - segs[i].va + segs[i].off);
    return -1;
}

static int cmprel(const void *a, const void *b) {
    const Rel *x = a, *y = b;
    return x->at < y->at ? -1 : x->at > y->at;
}

static void load_elf(void) {
    if (libl < 64 || memcmp(lib, "\177ELF", 4)) die("%s is not an ELF library", "libil2cpp.so");
    if (lib[4] != 2 || rd16(lib + 18) != 183) die("%s is not a 64-bit ARM (arm64-v8a) library", "libil2cpp.so");
    uint64_t phoff = rd64(lib + 32);
    uint16_t phes = rd16(lib + 54), phn = rd16(lib + 56);
    uint64_t dynoff = 0, dynsz = 0;
    for (int i = 0; i < phn; i++) {
        const uint8_t *p = lib + phoff + (size_t)i * phes;
        uint32_t type = rd32(p);
        if (type == 1 && nsegs < 16) {
            segs[nsegs].flags = rd32(p + 4);
            segs[nsegs].off = rd64(p + 8); segs[nsegs].va = rd64(p + 16); segs[nsegs].fsz = rd64(p + 32);
            nsegs++;
        } else if (type == 2) { dynoff = rd64(p + 8); dynsz = rd64(p + 32); }
    }
    uint64_t rela = 0, relasz = 0;
    for (uint64_t o = dynoff; dynoff && o + 16 <= dynoff + dynsz; o += 16) {
        int64_t tag = (int64_t)rd64(lib + o);
        if (tag == 0) break;
        if (tag == 7) rela = rd64(lib + o + 8);
        if (tag == 8) relasz = rd64(lib + o + 8);
    }
    if (rela && relasz) {
        int64_t ro = v2o(rela);
        if (ro < 0 || (uint64_t)ro + relasz > libl) die("%s: its relocations are outside the file", "libil2cpp.so");
        size_t n = relasz / 24;
        rels = malloc(n * sizeof(Rel));
        if (!rels) die("not enough memory for %s", "the relocations");
        for (size_t i = 0; i < n; i++) {
            const uint8_t *r = lib + ro + i * 24;
            if ((rd64(r + 8) & 0xffffffff) == 1027) { rels[nrels].at = rd64(r); rels[nrels].to = rd64(r + 16); nrels++; }
        }
        qsort(rels, nrels, sizeof(Rel), cmprel);
    }
}

/* the pointer stored at va: its relocation's addend, else the bytes in place (RELR, prelinked) */
static uint64_t ptr_at(uint64_t va) {
    size_t lo = 0, hi = nrels;
    while (lo < hi) {
        size_t mid = (lo + hi) / 2;
        if (rels[mid].at < va) lo = mid + 1; else hi = mid;
    }
    if (lo < nrels && rels[lo].at == va) return rels[lo].to;
    int64_t o = v2o(va);
    return (o >= 0 && (size_t)o + 8 <= libl) ? rd64(lib + o) : 0;
}

static int in_code(uint64_t va) {
    for (int i = 0; i < nsegs; i++)
        if ((segs[i].flags & 1) && va >= segs[i].va && va + 8 <= segs[i].va + segs[i].fsz) return 1;
    return 0;
}

/* the image's Il2CppCodeGenModule: { const char* moduleName; uint32 methodPointerCount; Il2CppMethodPointer* methodPointers; ... } */
static int try_module(uint64_t m, uint64_t *mp, uint32_t *count) {
    int64_t co = v2o(m + 8);
    if (co < 0) return 0;
    uint32_t c = rd32(lib + co);
    uint64_t p = ptr_at(m + 16);
    if (!c || c > 10000000 || !p || v2o(p) < 0) return 0;
    *mp = p; *count = c;
    return 1;
}

static void find_module(const char *image, uint64_t *mp, uint32_t *count) {
    size_t il = strlen(image) + 1;
    int hits = 0;
    for (size_t pos = 1; pos + il <= libl; pos++) {
        const uint8_t *s = memchr(lib + pos, image[0], libl - pos - il + 1);
        if (!s) break;
        pos = s - lib;
        if (lib[pos - 1] || memcmp(s, image, il)) continue;
        uint64_t sva = 0; int ok = 0;
        for (int i = 0; i < nsegs; i++)
            if (pos >= segs[i].off && pos < segs[i].off + segs[i].fsz) { sva = pos - segs[i].off + segs[i].va; ok = 1; break; }
        if (!ok) continue;
        /* a relocated pointer to the name */
        for (size_t i = 0; i < nrels; i++)
            if (rels[i].to == sva && try_module(rels[i].at, mp, count)) hits++;
        /* an in-place pointer to it (RELR or prelinked libraries) */
        if (!hits)
            for (int g = 0; g < nsegs; g++) {
                if (!(segs[g].flags & 2)) continue;
                for (uint64_t o = (segs[g].off + 7) & ~7ull; o + 8 <= segs[g].off + segs[g].fsz; o += 8)
                    if (rd64(lib + o) == sva && try_module(o - segs[g].off + segs[g].va, mp, count)) hits++;
            }
    }
    if (!hits) absent("%s: no code module of that name in libil2cpp.so", image);
    if (hits > 1) die("%s: more than one code module has that name", image);
}

int main(int argc, char **argv) {
    int check = 0, a = 1;
    if (a < argc && !strcmp(argv[a], "--check")) { check = 1; a++; }
    if (argc - a < 5) {
        fprintf(stderr, "usage: %s [--check] <libil2cpp.so> <base.apk|global-metadata.dat> <Image.dll> <Namespace.Class> <Method[:false|:true][?]>...\n", prog);
        return 2;
    }
    const char *libpath = argv[a], *src = argv[a + 1], *image = argv[a + 2], *full = argv[a + 3];
    char ns[256];
    const char *dot = strrchr(full, '.');
    const char *cls = dot ? dot + 1 : full;
    size_t nsl = dot ? (size_t)(dot - full) : 0;
    if (nsl >= sizeof ns) die("namespace too long: %s", full);
    memcpy(ns, full, nsl); ns[nsl] = 0;

    tinf_init();
    Meta m;
    size_t sl;
    uint8_t *s = slurp(src, &sl);
    if (sl >= 4 && rd32(s) == 0xFAB11BAF) { m.b = s; m.l = sl; }
    else {
        size_t ml;
        uint8_t *mb = zip_entry(s, sl, META_PATH, &ml);
        if (!mb) die("%s has no IL2CPP metadata (a Mono build?)", src);
        free(s);
        m.b = mb; m.l = ml;
    }
    if (m.l < 8 + 20 * 12 || rd32(m.b) != 0xFAB11BAF) die("%s: not IL2CPP metadata", "global-metadata.dat");
    m.ver = rd32(m.b + 4);
    if (m.ver < 38 || m.ver > 103) {
        char v[16]; snprintf(v, sizeof v, "%u", m.ver);
        die("IL2CPP metadata version %s is not supported (38 - 103)", v);
    }

    MethodDef defs[512];
    int nd = class_methods(&m, ns, cls, defs, 512);

    lib = slurp(libpath, &libl);
    load_elf();
    uint64_t mp; uint32_t count;
    find_module(image, &mp, &count);
    printf("%s: Unity metadata v%u, %s (%d methods), %s (%u method pointers)\n", prog, m.ver, full, nd, image, count);

    int changed = 0, failed = 0;
    for (int i = a + 4; i < argc; i++) {
        char want[256];
        snprintf(want, sizeof want, "%s", argv[i]);
        size_t wl = strlen(want);
        int optional = wl && want[wl - 1] == '?';
        if (optional) want[--wl] = 0;
        int kind = 0; /* 0 void, 1 false, 2 true */
        char *colon = strchr(want, ':');
        if (colon) {
            if (!strcmp(colon + 1, "false")) kind = 1;
            else if (!strcmp(colon + 1, "true")) kind = 2;
            else { fprintf(stderr, "%s: %s: unknown return (false or true)\n", prog, argv[i]); return 2; }
            *colon = 0;
        }
        int hit = -1, dup = 0;
        for (int d = 0; d < nd; d++) if (!strcmp(defs[d].name, want)) { if (hit >= 0) dup = 1; hit = d; }
        if (hit < 0) {
            printf("  %s: not in this build%s\n", want, optional ? " (optional, skipped)" : "");
            if (!optional) failed = 1;
            continue;
        }
        if (dup) { printf("  %s: overloaded, cannot tell which (not patched)\n", want); failed = 1; continue; }
        uint32_t rid = defs[hit].token & 0xffffff;
        if (!rid || rid > count) { printf("  %s: token outside the code module\n", want); failed = 1; continue; }
        uint64_t fva = ptr_at(mp + 8ull * (rid - 1));
        int64_t fo = fva ? v2o(fva) : -1;
        if (!fva || fo < 0 || !in_code(fva)) { printf("  %s: no compiled code (stripped or generic)\n", want); if (!optional) failed = 1; continue; }
        uint32_t ins[2] = { 0xd65f03c0, 0 };
        int nins = 1;
        if (kind) { ins[0] = kind == 1 ? 0x52800000 : 0x52800020; ins[1] = 0xd65f03c0; nins = 2; }
        if (rd32(lib + fo) == ins[0] && (nins == 1 || rd32(lib + fo + 4) == ins[1])) {
            printf("  %s at 0x%llx: stubbed already\n", want, (unsigned long long)fo);
            continue;
        }
        printf("  %s at 0x%llx: %s\n", want, (unsigned long long)fo, check ? "would be stubbed" : "stubbed");
        for (int k = 0; k < nins; k++) wr32(lib + fo + 4 * k, ins[k]);
        changed = 1;
    }
    if (failed) { fprintf(stderr, "%s: this build does not have everything the patch needs; nothing was written\n", prog); return 1; }
    if (check || !changed) { printf("%s: %s\n", prog, check ? "check only, nothing written" : "nothing to do"); return 0; }

    char tmp[4096];
    snprintf(tmp, sizeof tmp, "%s.stub-tmp", libpath);
    int fd = open(tmp, O_WRONLY | O_CREAT | O_TRUNC, 0644);
    if (fd < 0) die("cannot write %s (is the card full?)", tmp);
    for (size_t w = 0; w < libl;) {
        ssize_t r = write(fd, lib + w, libl - w);
        if (r <= 0) { unlink(tmp); die("cannot write %s (is the card full?)", tmp); }
        w += r;
    }
    if (fsync(fd) < 0 || close(fd) < 0) { unlink(tmp); die("cannot write %s (is the card full?)", tmp); }
    if (rename(tmp, libpath) < 0) { unlink(tmp); die("cannot replace %s", libpath); }
    sync();
    printf("%s: %s patched\n", prog, libpath);
    return 0;
}
