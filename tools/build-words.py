#!/usr/bin/env python3
"""The English page's pronunciations, from the CMU Pronouncing Dictionary.

    curl -O https://raw.githubusercontent.com/cmusphinx/cmudict/master/cmudict.dict
    tools/build-words.py cmudict.dict

Writes assets/en/words.txt. Its first line names the sounds, in order; every
other line is a word and its sounds, one character each: A for the first sound,
B for the second, on through Z and then a, b, c.
"""
import re
import sys
from pathlib import Path
from string import ascii_lowercase, ascii_uppercase

SOUNDS = ('p b t d k g f v th dh s z sh zh h ch jh m n ng l r y w '
          'iy ih eh ae aa ao uh uw ah ax er axr ey ay oy aw ow').split()
CODE = dict(zip(SOUNDS, ascii_uppercase + ascii_lowercase))

# The dictionary gives some words several ways; its first is used, except here,
# where another reading is the likelier one for a word standing alone.
PREFER = {
    'read': 'R IY1 D', 'live': 'L IH1 V', 'lead': 'L IY1 D', 'wind': 'W IH1 N D',
    'close': 'K L OW1 Z', 'use': 'Y UW1 Z', 'tear': 'T IH1 R', 'bow': 'B OW1',
    'wound': 'W UW1 N D', 'record': 'R EH1 K ER0 D', 'perfect': 'P ER1 F IH2 K T',
    # not in the dictionary
    'pinyin': 'P IH1 N Y IH0 N', 'glissant': 'G L IY0 S AA1 N', 'emoji': 'IH0 M OW1 JH IY0',
}


def code(phones):
    out = ''
    for phone in phones.split():
        name, stress = phone.rstrip('012').lower(), phone[-1]
        # Two sounds are written the same in the dictionary, told apart by stress.
        if name == 'ah' and stress == '0':
            name = 'ax'      # about, not cup
        elif name == 'er' and stress == '0':
            name = 'axr'     # teacher, not bird
        elif name == 'hh':
            name = 'h'
        out += CODE[name]
    return out


words = {}
for line in Path(sys.argv[1]).read_text(encoding='utf-8').splitlines():
    word, phones = line.split('#')[0].strip().split(' ', 1)
    if re.fullmatch(r"[a-z]+(?:'[a-z]+)*", word):  # drops second readings, like read(2)
        words.setdefault(word, code(phones))
words.update({word: code(phones) for word, phones in PREFER.items()})

out = Path(__file__).resolve().parent.parent / 'assets/en/words.txt'
out.write_text('\n'.join([' '.join(SOUNDS), *(f'{w} {c}' for w, c in sorted(words.items()))]) + '\n')
print(f'{len(words)} words, {out.stat().st_size / 1e6:.1f} MB')
