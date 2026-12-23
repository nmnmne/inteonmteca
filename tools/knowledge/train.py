"""Train the browser's retrieval network from the checked-in question sets."""
import base64
from collections import Counter
import json
from pathlib import Path
import math
import re
import sys

import numpy as np
import torch
from torch import nn

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(__file__).parent
DEPTH = 80
STOP = """что это такое как чем для где на за зачем про почему и или а в с из мне по же давай ты
пожалуйста можешь расскажи расскажите объясни объясните скажи такое работает простыми словами
такой такая значит работает делают нужен нужна нужно чего можно за это если вообще пожалуйста коротко кратко""".split()
DATA = [item for name in ('lessons', 'dialogue')
        for item in json.loads((SRC / (name + '.json')).read_text(encoding='utf-8'))]
torch.set_num_threads(3)


def features(text):
    words = re.findall(r'[а-яa-z0-9]+', text.lower().replace('ё', 'е'))
    terms = [word for word in words if word not in STOP] or words
    result = set()
    for word in terms:
        result.add('=' + word)
        padded = '^' + word + '$'
        for width in (3, 4):
            for i in range(len(padded) - width + 1):
                result.add(padded[i:i+width])
    return result


def pack(weight):
    x = weight.detach().numpy().T
    scale = float(np.abs(x).max()) / 127.
    return {'scale': scale, 'data': base64.b64encode(np.rint(x/scale).astype('int8').tobytes()).decode()}


def train(validation):
    torch.manual_seed(14)
    examples = [(features(q), i) for i, d in enumerate(DATA)
                for q in (d['questions'][:-1] if validation else d['questions'])]
    # Train against the explanations too, so e.g. a function name found
    # only in an example can activate the right answer.
    queries = len(examples)
    examples.extend((features(d['answer']), i) for i, d in enumerate(DATA) if d.get('source'))
    freq = Counter(f for fs, _ in examples for f in fs)
    vocab = sorted(freq)
    index = {name: i for i, name in enumerate(vocab)}
    idf = [round((1. + math.log((len(examples)+1)/(freq[f]+1))) *
                 (1.7 if f.startswith('=') else 1.), 3) for f in vocab]

    def vector(feats):
        ids = sorted(index[f] for f in feats if f in index)
        x = torch.zeros(len(vocab))
        x[ids] = torch.tensor([idf[i] for i in ids])
        return x/x.norm().clamp(min=1)

    x = torch.stack([vector(feats) for feats, _ in examples])
    y = torch.tensor([i for _, i in examples])
    net = nn.Sequential(nn.Dropout(.18), nn.Linear(len(vocab), DEPTH, bias=False),
                        nn.ReLU(), nn.Dropout(.14), nn.Linear(DEPTH, len(DATA), bias=False))
    optimizer = torch.optim.AdamW(net.parameters(), lr=.025)
    for _ in range(65):
        optimizer.zero_grad(set_to_none=True)
        loss = nn.functional.cross_entropy(net(x), y)
        loss.backward()
        optimizer.step()
    net.eval()
    if validation:
        test = torch.stack([vector(features(d['questions'][-1])) for d in DATA])
        predicted = net(test).argmax(dim=1)
        matched = predicted == torch.arange(len(DATA))
        print(f'Held-out top-1 (before abstention): {int(matched.sum())}/{len(DATA)}')
        if '--detail' in sys.argv:
            for i, ok in enumerate(matched):
                if not ok:
                    print(DATA[i]['questions'][-1], '->', DATA[int(predicted[i])]['questions'][0])
        return
    print(f'{len(examples)} inputs, {len(vocab)} features, {len(DATA)} classes,',
          f'{sum(p.numel() for p in net.parameters())} weights,',
          f'{int((net(x[:queries]).argmax(dim=1)==y[:queries]).sum())}/{queries} training matches')
    return dict(stop=STOP, width=DEPTH, vocab=vocab, idf=idf, lessons=DATA,
                layer=pack(net[1].weight), head=pack(net[4].weight))


if __name__ == '__main__':
    train(True)
    asset = ROOT / 'assets' / 'inteon'
    asset.mkdir(exist_ok=True)
    (asset / 'retriever-v1.json').write_text(
        json.dumps(train(False), ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf-8')
