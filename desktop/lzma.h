// Unpacks the pieces of the installer: raw LZMA with the settings of desktop/setup_pack.py (lc 3, lp 0, pb 2), the
// whole piece in memory. Written from the published description of the format. Damaged data never leaves the buffers;
// what comes out is checked against its SHA-256 by the caller.
#pragma once
#include <algorithm>
#include <cstdint>
#include <cstring>
#include <memory>
#include <vector>

class Lzma {
    typedef uint16_t Prob;
    const unsigned char *in, *const inEnd;
    uint32_t range = 0xFFFFFFFF, code = 0;
    bool broken = false;

    // Everything here is a Prob; Unpack() sets all of them to one half.
    struct Lengths { Prob longer, longest, low[4][8], mid[4][8], high[256]; };
    struct Model {
        Prob literal[8][0x300], match[12][4], rep[12], rep0[12], rep1[12], rep2[12], rep0Long[12][4];
        Prob slot[4][64], special[115], align[16];
        Lengths matched, repeated;
    };
    std::unique_ptr<Model> m = std::make_unique<Model>();

    void Refill() {
        if (range >= 1u << 24) return;
        range <<= 8;
        code <<= 8;
        if (in < inEnd) code |= *in++;
        else broken = true;
    }
    uint32_t Bit(Prob& p) {
        const uint32_t bound = (range >> 11) * p;
        uint32_t bit = 0;
        if (code < bound) {
            range = bound;
            p += (Prob)((2048 - p) >> 5);
        } else {
            range -= bound;
            code -= bound;
            p -= p >> 5;
            bit = 1;
        }
        Refill();
        return bit;
    }
    uint32_t Direct(int bits) {
        uint32_t v = 0;
        while (bits--) {
            range >>= 1;
            const uint32_t bit = code >= range;
            if (bit) code -= range;
            v = v << 1 | bit;
            Refill();
        }
        return v;
    }
    uint32_t Tree(Prob* p, int bits) {
        uint32_t i = 1;
        for (int k = 0; k < bits; k++) i = i << 1 | Bit(p[i]);
        return i - (1u << bits);
    }
    uint32_t Backward(Prob* p, int bits) {
        uint32_t i = 1, v = 0;
        for (int k = 0; k < bits; k++) {
            const uint32_t bit = Bit(p[i]);
            i = i << 1 | bit;
            v |= bit << k;
        }
        return v;
    }
    uint32_t Length(Lengths& l, size_t pos) {
        if (!Bit(l.longer)) return 2 + Tree(l.low[pos], 3);
        if (!Bit(l.longest)) return 10 + Tree(l.mid[pos], 3);
        return 18 + Tree(l.high, 8);
    }
    uint32_t Distance(uint32_t length) {
        const uint32_t slot = Tree(m->slot[std::min(length - 2, 3u)], 6);
        if (slot < 4) return slot;
        const int bits = (int)(slot >> 1) - 1;
        const uint32_t base = (2 | (slot & 1)) << bits;
        if (slot < 14) return base + Backward(m->special + base - slot, bits);
        const uint32_t high = Direct(bits - 4) << 4;
        return base + high + Backward(m->align, 4);
    }

public:
    Lzma(const unsigned char* data, size_t size) : in(data), inEnd(data + size) {}

    /** Fills `out` completely; false when the data does not do that. */
    bool Unpack(std::vector<unsigned char>& out) {
        std::fill_n((Prob*)m.get(), sizeof(Model) / sizeof(Prob), (Prob)1024);
        if (inEnd - in < 5 || *in++) return false;
        for (int i = 0; i < 4; i++) code = code << 8 | *in++;
        const size_t size = out.size();
        size_t at = 0, back[4] = { 1, 1, 1, 1 };  // The latest distances.
        unsigned state = 0;
        while (at < size && !broken) {
            const size_t pos = at & 3;
            if (!Bit(m->match[state][pos])) {
                Prob* p = m->literal[at ? out[at - 1] >> 5 : 0];
                uint32_t c = 1;
                if (state >= 7) {  // After a copy, the byte that would have come next is a good guess.
                    if (back[0] > at) return false;
                    uint32_t guess = out[at - back[0]];
                    while (c < 0x100) {
                        const uint32_t g = guess >> 7 & 1, bit = Bit(p[((1 + g) << 8) + c]);
                        guess <<= 1;
                        c = c << 1 | bit;
                        if (g != bit) break;
                    }
                }
                while (c < 0x100) c = c << 1 | Bit(p[c]);
                out[at++] = (unsigned char)c;
                state = state < 4 ? 0 : state < 10 ? state - 3 : state - 6;
                continue;
            }
            size_t length;
            if (!Bit(m->rep[state])) {
                const uint32_t n = Length(m->matched, pos);
                back[3] = back[2];
                back[2] = back[1];
                back[1] = back[0];
                back[0] = (size_t)Distance(n) + 1;
                length = n;
                state = state < 7 ? 7 : 10;
            } else {
                if (!Bit(m->rep0[state])) {
                    if (!Bit(m->rep0Long[state][pos])) {
                        if (back[0] > at) return false;
                        out[at] = out[at - back[0]];
                        at++;
                        state = state < 7 ? 9 : 11;
                        continue;
                    }
                } else {
                    const int which = !Bit(m->rep1[state]) ? 1 : !Bit(m->rep2[state]) ? 2 : 3;
                    std::rotate(back, back + which, back + which + 1);
                }
                length = Length(m->repeated, pos);
                state = state < 7 ? 8 : 11;
            }
            if (back[0] > at || length > size - at) return false;
            for (const size_t end = at + length; at < end; at++) out[at] = out[at - back[0]];
        }
        return !broken;
    }
};

/** Programs are packed with the targets of their calls and jumps counted from the start of the piece, which repeat more. */
inline void RestoreCalls(std::vector<unsigned char>& d) {
    const int64_t size = (int64_t)d.size();
    for (int64_t i = 0; i + 5 <= size; i++) {
        if ((d[i] & 0xFE) != 0xE8) continue;
        int32_t v;
        memcpy(&v, &d[i + 1], 4);
        if (v >= 0 && v < size) v = (int32_t)(v - i);
        else if (v < 0 && v >= -i) v = (int32_t)(v + size);
        memcpy(&d[i + 1], &v, 4);
        i += 4;
    }
}
