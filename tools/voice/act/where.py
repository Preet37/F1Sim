"""Where the models are, and where work is kept. All of it is outside the repository except the clips."""
import os
HERE=os.path.dirname(os.path.abspath(__file__))
MODELS=os.environ.get('F1_VOICE_MODELS',HERE+'/../.cache/models')+'/'
WORK=os.environ.get('F1_VOICE_WORK',HERE+'/../.cache/act')+'/'
EAR=os.environ.get('F1_VOICE_EAR',HERE+'/../.cache/models/ear')+'/'
EAR_PYTHON=os.environ.get('F1_VOICE_EAR_PYTHON','python3')
TURBO=MODELS+'ResembleAI__chatterbox-turbo-ONNX/'
DESIGN=MODELS+'Qwen__Qwen3-TTS-12Hz-1.7B-VoiceDesign'
PHONES=MODELS+'onnx-community__wav2vec2-lv-60-espeak-cv-ft-ONNX/'
REFS=os.path.join(os.path.dirname(HERE),'refs','')
