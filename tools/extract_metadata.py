"""Read constants and text out of Moon Sweepers' global-metadata.dat.

Usage:
    python extract_metadata.py "<game>/MoonSweepers_Data/il2cpp_data/Metadata/global-metadata.dat" out_dir

Writes out_dir/literals.txt (every string literal, one per line) and
out_dir/constants.tsv (namespace, class, field, kind, value) for your own copy of
the game. Nothing is modified and the game does not need to run.

Layout notes, worked out on metadata version 108 (Unity 6000.6, game 1.1.2):
the header is sanity, version, then (offset, size, count) triples, one per section.
ponytail: section numbers and struct offsets are hard-coded for v108; if a game
update changes the version, the self-check below fails and they need re-finding.
"""
import struct
import sys

LITERAL_TABLE, LITERAL_DATA, STRINGS = 0, 1, 2
FIELD_DEFAULTS, DEFAULT_DATA, FIELDS, TYPEDEFS = 7, 8, 11, 19


def compressed_uint(b, p):
    x = b[p]
    if x < 0x80:
        return x, 1
    if x & 0xC0 == 0x80:
        return ((x & 0x3F) << 8) | b[p + 1], 2
    if x & 0xE0 == 0xC0:
        return ((x & 0x1F) << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3], 4
    if x == 0xF0:
        return struct.unpack_from("<I", b, p + 1)[0], 5
    return (0xFFFFFFFE if x == 0xFE else 0xFFFFFFFF), 1


def zigzag(u):
    return -((u >> 1) + 1) if u & 1 else u >> 1


def nice(f):
    return f == 0 or (1e-4 <= abs(f) <= 1e8 and len(repr(round(f, 5))) <= 10)


def main(path, out_dir):
    d = open(path, "rb").read()
    sanity, version = struct.unpack_from("<II", d, 0)
    assert sanity == 0xFAB11BAF, "not an il2cpp metadata file"
    if version != 108:
        print(f"warning: metadata version {version}, layout was worked out on 108")
    sec = [struct.unpack_from("<3I", d, 8 + 12 * i) for i in range(20)]

    # string literals: a table of u32 offsets into one UTF-8 blob
    toff, tsize, tcnt = sec[LITERAL_TABLE]
    doff = sec[LITERAL_DATA][0]
    offs = struct.unpack_from(f"<{tcnt}I", d, toff)
    literals = [d[doff + offs[i]:doff + offs[i + 1]].decode("utf-8", "replace") for i in range(tcnt - 1)]
    with open(f"{out_dir}/literals.txt", "w", encoding="utf-8") as f:
        f.write("\n".join(s.replace("\n", "\\n") for s in literals))

    str_off = sec[STRINGS][0]

    def name(ix):
        return d[str_off + ix:d.find(b"\0", str_off + ix)].decode("utf-8", "replace")

    # which class owns which field: typedef = name u32, namespace u32, ... fieldStart u16 @20, fieldCount u16 @43
    t_off, t_size, t_cnt = sec[TYPEDEFS]
    t_len = t_size // t_cnt
    owner = {}
    for t in range(t_cnt):
        base = t_off + t * t_len
        nm, ns = struct.unpack_from("<II", d, base)
        start, count = struct.unpack_from("<H", d, base + 20)[0], struct.unpack_from("<H", d, base + 43)[0]
        if start != 0xFFFF:
            for fi in range(start, start + count):
                owner[fi] = (ns, nm)

    # field default values: fieldIndex u16, typeIndex u16, dataIndex u32
    f_off = sec[FIELDS][0]
    v_off, _, v_cnt = sec[FIELD_DEFAULTS]
    b_off, b_size, _ = sec[DEFAULT_DATA]
    entries = [struct.unpack_from("<HHI", d, v_off + i * 8) for i in range(v_cnt)]
    order = sorted({e[2] for e in entries}) + [b_size]
    nxt = dict(zip(order, order[1:]))

    rows = []
    for fi, _, di in entries:
        p, length = b_off + di, nxt[di] - di
        raw = d[p:p + length]
        u, n = compressed_uint(d, p)
        if length == 4 and nice(struct.unpack_from("<f", d, p)[0]):
            kind, value = "float", round(struct.unpack_from("<f", d, p)[0], 5)
        elif length == 8 and nice(struct.unpack_from("<d", d, p)[0]):
            kind, value = "double", round(struct.unpack_from("<d", d, p)[0], 6)
        elif length <= 5 and n == length:
            kind, value = "int", zigzag(u)
        elif n + (u >> 1) == length:
            kind, value = "string", raw[n:].decode("utf-8", "replace")
        else:
            kind, value = "raw", raw.hex()
        ns, nm = owner.get(fi, (None, None))
        rows.append((name(ns) if ns is not None else "?", name(nm) if nm is not None else "?",
                     name(struct.unpack_from("<I", d, f_off + fi * 10)[0]), kind, value))

    with open(f"{out_dir}/constants.tsv", "w", encoding="utf-8") as f:
        f.write("\n".join("\t".join(map(str, r)) for r in rows))

    # self-check against numbers the studio has published in its patch notes
    known = {r[2]: r[4] for r in rows if r[1] == "MoonWorld"}
    assert known.get("CatcherStoreKg") == 100.0 and known.get("MaxSavedCapsules") == 90000, \
        "self-check failed: the metadata layout has probably changed"
    print(f"{len(literals)} literals, {len(rows)} constants, self-check passed")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
