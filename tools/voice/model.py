"""
The speech model with its insides reachable.

The published ONNX file takes text and speed and gives sound. Two things inside it
are worth having: how long it decided every sound should last, which is where each
word starts and is what lets a sentence be cut cleanly; and the pitch curve it
planned, which is the difference between somebody reading a line and somebody
shouting it. This opens the file, adds the first as an output and puts two knobs on
the second, and saves the result beside it. Nothing that was learned is touched.

  pitch   1 is the voice's own height, 1.12 is a voice raised over a crowd
  range   1 is its own melody, 1.4 swings further, 0.8 is flat and tired
"""
import os

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

FRAME = 600        # samples of sound for one step of the durations, at 24 kHz
RATE = 24000

F0 = '/encoder/Squeeze_output_0'
STEPS = '/encoder/Clip_output_0'


def open_up(src: str, dst: str) -> str:
    """Writes the opened copy once and gives its path."""
    if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
        return dst
    m = onnx.load(src)
    g = m.graph
    made = {o for n in g.node for o in n.output}
    if F0 not in made or STEPS not in made:
        raise SystemExit('This is not the model file the tool was written for. See README.md.')

    def const(name: str, value) -> str:
        g.initializer.append(numpy_helper.from_array(np.asarray(value), name))
        return name

    g.input.append(helper.make_tensor_value_info('pitch', TensorProto.FLOAT, [1]))
    g.input.append(helper.make_tensor_value_info('range', TensorProto.FLOAT, [1]))
    floor = const('f1_floor', np.array([40.0], np.float32))
    one = const('f1_one', np.array([1.0], np.float32))
    axes = const('f1_axes', np.array([-1], np.int64))

    # Around the sentence's own middle, in ratios, and only where the voice sounds.
    new = [
        helper.make_node('Greater', [F0, floor], ['f1_on'], name='f1_on'),
        helper.make_node('Cast', ['f1_on'], ['f1_onf'], name='f1_onf', to=TensorProto.FLOAT),
        helper.make_node('Max', [F0, floor], ['f1_safe'], name='f1_safe'),
        helper.make_node('Log', ['f1_safe'], ['f1_log'], name='f1_log'),
        helper.make_node('Mul', ['f1_log', 'f1_onf'], ['f1_logon'], name='f1_logon'),
        helper.make_node('ReduceSum', ['f1_logon', axes], ['f1_sum'], name='f1_sum', keepdims=1),
        helper.make_node('ReduceSum', ['f1_onf', axes], ['f1_n0'], name='f1_n0', keepdims=1),
        helper.make_node('Max', ['f1_n0', one], ['f1_n'], name='f1_n'),
        helper.make_node('Div', ['f1_sum', 'f1_n'], ['f1_mid'], name='f1_mid'),
        helper.make_node('Sub', ['f1_log', 'f1_mid'], ['f1_off'], name='f1_off'),
        helper.make_node('Mul', ['f1_off', 'range'], ['f1_wide'], name='f1_wide'),
        helper.make_node('Add', ['f1_wide', 'f1_mid'], ['f1_back'], name='f1_back'),
        helper.make_node('Exp', ['f1_back'], ['f1_hz'], name='f1_hz'),
        helper.make_node('Mul', ['f1_hz', 'pitch'], ['f1_up'], name='f1_up'),
        helper.make_node('Where', ['f1_on', 'f1_up', F0], ['f1_f0'], name='f1_f0'),
        helper.make_node('Cast', [STEPS], ['steps'], name='f1_steps', to=TensorProto.FLOAT),
        helper.make_node('Identity', ['f1_f0'], ['f0'], name='f1_f0out'),
    ]
    at = next(i for i, n in enumerate(g.node) if F0 in n.output) + 1
    for n in g.node:
        for i, name in enumerate(n.input):
            if name == F0:
                n.input[i] = 'f1_f0'
    for i, n in enumerate(new):
        g.node.insert(at + i, n)
    g.output.append(helper.make_tensor_value_info('steps', TensorProto.FLOAT, None))
    g.output.append(helper.make_tensor_value_info('f0', TensorProto.FLOAT, None))
    onnx.save(m, dst + '.part')
    os.replace(dst + '.part', dst)
    return dst
