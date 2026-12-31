"""The people of the story, for the game: `public/assets/story/people/`.

    PEOPLE_DATA=…/assets python3 tools/people/cast.py <who,who…|all> <out folder> [head|face|hair]

Everybody is made up; none is meant to be anybody. Who they are is in
`src/story/cast.ts`. `head` skips the clothes, for looking at a face quickly;
`face` makes the skin of the head, brows and lashes again and `hair` the hair,
and both leave the rest of the file as it is. With PEOPLE_CACHE, a folder, clothes
that have been let fall once (`drape.py`) are not let fall again.
"""
import subprocess, sys, tempfile, time
from figure import *
from hair import *
from tiles import BROWS
from outfits import *
from seat import seat
from driver import *

HERE = os.path.dirname(os.path.abspath(__file__))
mix = dict


def face(**k):
    """Shape names with the folder left off; a leading `both_` means both sides, `l_` or `r_` one."""
    out = {}
    for name, v in k.items():
        n = name.replace('_', '-')
        for side in ('l-', 'r-') if n.startswith('both-') else ('',):
            m = side + n[5:] if side else n; part = m[2:] if m[:2] in ('l-', 'r-') else m
            folder = 'armslegs' if part.startswith('upperarm') else 'eyes' if part.startswith('eye-') else 'ears' if part.startswith('ear') else 'cheek' if part.startswith('cheek') and m[:2] in ('l-', 'r-') else part.split('-')[0]
            if folder == 'eyebrows':
                folder = 'eyebrows'
            out[f'{folder}/{m}'] = v
    for n in out:
        assert n in TARGETS.meta['targets'], n
    return out


def layers(*rows, fine=False):
    """(how many, how wide, steps, off the head, depth, mess, share of the length) from the scalp outwards. Under wide locks there is a closed one, so that the head is covered; short hair is all fine strands, for closed locks cut short look like leaves. Neighbours differ little: a head of hair is one thing."""
    return [dict(count=n, wide=w, steps=k, off=o, depth=.80 + .20 * d, mess=m if fine else m * .65, long=l, tilt=.10 if w > .0115 else .18, root=(.90 if w > .0115 else .80) if i == 0 else .86 if w < .0085 else .96, strip='thin' if w <= .0115 else 'lock' if i else 'full') for i, (n, w, k, o, d, m, l) in enumerate(rows)]


CAST = {
    'you': dict(build=(.21, .23, .08), sex='male', race=CA, old=.10, ideal=.3, muscle=.52, weight=.42, skin='young_caucasian_male', seed=2, wear='driver', helmet=True, shape={}),
    'owen': dict(
        build=(.22, .25, .12), sex='male', race=CA, old=.36, ideal=0., muscle=.40, weight=.40, skin='middleage_caucasian_male', seed=3, wear='team', complexion=(.44, .262, .186),
        eyes='grey', eye_tone=.66, eye_sat=.55, brow='004', brow_rgb=(.045, .034, .027), brow_a=.85,
        hair=dict(comb=cropped(top=.036, side=.018, back=.021, lift=.26, front=.34, across=.95), rgb=(.034, .024, .018), light=(.30, .285, .27), tone=two_tone(.07, .22), fall=.10, lone=1.35, layers=layers(
            (520, .0110, 3, .0005, .55, .10, 1.), (460, .0086, 3, .0015, .80, .13, 1.), (300, .0060, 3, .0025, 1., .20, 1.1)), edging=dict(count=340)),
        hairline=-.009, hair_rgb=(.034, .026, .021), beard=.62, beard_rgb=(.06, .052, .047), scalp=.92, tired=.7, lines=.85, flush=.8,
        shape=face(head_rectangular=.35, head_oval=.35, nose_hump_incr=.45, nose_scale_vert_incr=.35, nose_point_down=.2, both_cheek_volume_decr=.5, both_cheek_bones_incr=.35, chin_height_incr=.15, both_eye_bag_incr=.35, mouth_scale_horiz_incr=.15,
                   l_eye_trans_in=.05, both_eye_height2_incr=.45, both_eye_corner2_down=.25, eyebrows_angle_up=.55, mouth_angles_up=.45, forehead_scale_vert_decr=.45, mouth_laugh_lines_in=.35, l_ear_flap_incr=.2, r_ear_flap_incr=.3, both_upperarm_muscle_incr=.45, both_upperarm_fat_incr=.25)),
    'ruth': dict(
        build=(.20, .20, .08, .06), sex='female', race=CA, old=.74, ideal=.25, muscle=.40, weight=.42, skin='old_caucasian_female', seed=5, wear='principal', complexion=(.50, .315, .235),
        eyes='blue', eye_tone=.80, eye_sat=.8, brow='006', brow_rgb=(.13, .115, .10), brow_a=.85, lash=.95,
        hair=dict(comb=bob(-.020), cut=level(-.088, None, rise=.012), seam=(-.020,), rgb=(.190, .187, .184), light=(.42, .416, .412), tone=two_tone(.50, .15, spread_=.035), fall=.62, cling=.62, turn=.48, puff=.0105, drape=.4, root=1.1, layers=layers(
            (320, .0185, 7, .0008, .6, .03, 1.), (240, .0150, 8, .0026, .85, .04, 1.), (170, .0080, 7, .0040, 1., .05, 1.)), edging=dict(count=420, long=.022)), gloss=1.2,
        hairline=-.017, hair_rgb=(.38, .375, .37), scalp=.985, scalp_even=.95, tired=.45, lines=1.1, flush=.8,
        shape=face(head_oval=.4, head_diamond=.3, both_cheek_bones_incr=.55, nose_hump_incr=.15, nose_point_up=.1, nose_width2_decr=.3, chin_prominent_incr=.25, chin_width_decr=.2, both_eye_height2_incr=.3, eyebrows_trans_up=.25, eyebrows_angle_up=.2,
                   mouth_angles_up=.35, mouth_upperlip_volume_incr=.2, neck_double_decr=.4)),
    'ivan': dict(
        build=(.14, .11, .0), sex='male', race=CA, old=.24, ideal=.3, muscle=.78, weight=.60, skin='young_caucasian_male', seed=7, wear='teammate', complexion=(.42, .245, .165),
        eyes='brownlight', eye_tone=.62, eye_sat=.75, brow='004', brow_rgb=(.020, .015, .012), brow_a=1., brow_heavy=.45,
        hair=dict(comb=cropped(top=.024, side=.0095, back=.012, lift=.42, across=.45, forward=.75), rgb=(.018, .013, .011), light=(.10, .075, .060), tone=two_tone(.10, .10), fall=.06, layers=layers(
            (760, .0092, 3, .0004, .62, .14, 1.), (700, .0076, 3, .0014, .95, .20, 1.)), edging=dict(count=640, long=.010, a=.6)), gloss=.7,
        hairline=-.002, hair_rgb=(.022, .017, .015), beard=.52, beard_rgb=(.040, .033, .029), scalp=.97, scalp_even=.86, tired=.35, lines=.5, flush=.8,
        shape=face(head_square=.65, head_scale_horiz_incr=.2, chin_width_incr=.55, chin_bones_incr=.6, nose_hump_incr=.35, nose_width2_incr=.4, nose_curve_convex=.2, nose_scale_horiz_incr=.2, eyebrows_trans_down=.35, both_eye_height2_incr=.42,
                   neck_scale_horiz_incr=.5, mouth_scale_horiz_incr=.3, mouth_angles_up=.35, mouth_lowerlip_volume_incr=.25, l_ear_flap_incr=.3)),
    'hanne': dict(
        build=(.20, .25, .13), sex='female', race=CA, old=.32, ideal=.3, muscle=.42, weight=.44, skin='middleage_caucasian_female', seed=17, wear='writer', complexion=(.52, .325, .24),
        eyes='deepblue', eye_tone=1.1, eye_sat=.7, brow='002', brow_rgb=(.145, .096, .055), brow_a=.80, lash=1.,
        hair=dict(comb=bob(.024), cut=level(-.136, None, rise=.018), seam=(.024,), seam_full=7., rgb=(.24, .155, .072), light=(.54, .39, .22), tone=two_tone(.42, spread_=.07), fall=.62, cling=.62, turn=.42, puff=.0080, drape=.7, root=1.1, layers=layers(
            (320, .0185, 7, .0008, .6, .03, 1.), (240, .0150, 8, .0026, .85, .045, 1.), (200, .0080, 7, .0042, 1., .08, 1.)), edging=dict(count=420, long=.022)), gloss=1.2,
        hairline=-.010, hair_rgb=(.46, .325, .175), scalp=.985, scalp_even=.95, tired=.3, lines=.45, flush=.9,
        shape=face(head_rectangular=.25, head_oval=.2, both_cheek_bones_incr=.35, chin_prominent_incr=.25, nose_scale_vert_incr=.2, nose_point_up=.2, nose_scale_horiz_decr=.2, both_eye_scale_incr=.12, both_eye_height2_incr=.3, mouth_angles_up=.35, mouth_scale_horiz_incr=.2, eyebrows_trans_up=.15, eyebrows_angle_up=.35)),
    'rory': dict(
        build=(.23, .26, .10), sex='male', race=CA, old=.06, ideal=.5, muscle=.55, weight=.42, skin='young_caucasian_male2', seed=11, wear='rival', complexion=(.52, .32, .235),
        eyes='lightblue', brow='002', brow_rgb=(.15, .092, .048), brow_a=.85,
        hair=dict(comb=cropped(top=.074, side=.040, back=.046, part_side=-1, forward=.30, across=1.05, lift=.34, front=.38), rgb=(.21, .125, .058), light=(.50, .34, .175), tone=two_tone(.36, spread_=.05), fall=.30, wave=.62, waves=105., puff=.012, layers=layers(
            (520, .0115, 5, .0008, .55, .10, 1.), (360, .0110, 6, .0026, .80, .14, 1.), (240, .0070, 6, .0044, 1., .22, 1.08)), edging=dict(count=360)), gloss=1.2,
        hairline=-.004, hair_rgb=(.17, .105, .052), beard=.10, beard_rgb=(.20, .13, .08), scalp=.8, tired=.12, lines=.12, flush=1.2,
        shape=face(head_oval=.55, head_invertedtriangular=.35, both_cheek_bones_incr=.4, chin_cleft_incr=.35, chin_width_decr=.15, nose_point_up=.3, nose_hump_decr=.3, nose_width2_decr=.2, both_eye_height2_incr=.35, both_eye_scale_incr=.15,
                   mouth_scale_horiz_incr=.35, mouth_angles_up=.75, mouth_lowerlip_volume_incr=.3, eyebrows_trans_up=.2, eyebrows_angle_up=.3)),
    'dominic': dict(
        build=(.20, .22, .08), sex='male', race=CA, old=.42, ideal=.35, muscle=.48, weight=.50, skin='middleage_caucasian_male', seed=19, wear='agent', complexion=(.42, .25, .172),
        eyes='green', eye_tone=.9, eye_sat=.6, brow='004', brow_rgb=(.028, .021, .017), brow_a=.95, brow_heavy=.15,
        hair=dict(comb=slicked(lift=.08, rise=.17), rgb=(.024, .017, .013), light=(.24, .23, .22), tone=two_tone(.02, .28), fall=.10, cling=.55, puff=.004, layers=layers(
            (420, .0135, 5, .0006, .60, .03, 1.), (380, .0110, 5, .0018, .85, .04, 1.), (200, .0076, 5, .0030, 1., .06, 1.)), edging=dict(count=360)), gloss=2.0,
        hairline=.003, hair_rgb=(.024, .019, .016), beard=.34, beard_rgb=(.050, .043, .038), scalp=.92, tired=.35, lines=.6, flush=.9,
        shape=face(head_diamond=.4, head_rectangular=.2, chin_cleft_incr=.5, chin_prominent_incr=.3, nose_greek_incr=.25, nose_point_width_decr=.3, both_cheek_bones_incr=.25, both_eye_height2_incr=.35, eyebrows_angle_up=.35, mouth_angles_up=.5, mouth_scale_horiz_incr=.2, mouth_upperlip_volume_decr=.2)),
    'walt': dict(
        build=(.27, .26, .06, .16), sex='male', race=CA, old=.92, ideal=0., muscle=.34, weight=.54, skin='old_caucasian_male', seed=13, wear='veteran', complexion=(.46, .265, .185),
        eyes='lightblue', eye_tone=.85, eye_sat=.7, brow='010', brow_rgb=(.27, .255, .235), brow_a=.9, lash=.5,
        hair=dict(comb=cropped(top=.036, side=.022, back=.026, forward=.25, across=1.1, lift=.26), rgb=(.165, .160, .152), light=(.34, .332, .324), tone=two_tone(.38, .25), fall=.15, puff=.004, layers=layers(
            (520, .0112, 3, .0005, .55, .12, 1.), (460, .0088, 3, .0016, .82, .16, 1.), (280, .0062, 3, .0028, 1., .24, 1.1)), edging=dict(count=380)),
        hairline=.010, hair_rgb=(.26, .25, .24), beard=.42, beard_rgb=(.30, .29, .28), scalp=.55, tired=.6, lines=1.3, flush=1.5,
        shape=face(head_round=.2, nose_volume_incr=.45, nose_hump_incr=.35, nose_scale_horiz_incr=.2, both_ear_scale_incr=.35, both_ear_lobe_incr=.5, both_eye_bag_incr=.55, both_eye_corner2_down=.3, eyebrows_angle_up=.45, both_eye_height2_incr=.3,
                   mouth_angles_up=.5, mouth_laugh_lines_in=.55, chin_jaw_drop_incr=.2, neck_double_incr=.3)),
}

# The career's own people, after their pictures in the menus (`portrait_cast.py`): the same faces, in smaller files.
CAST.update({
    'engineer': dict(CAST['owen'], light='wear', wear='engineer'),       # there is one race engineer in this game
    'mechanic': dict(
        light=True, sex='male', race=CA, old=.52, ideal=.1, muscle=.48, weight=.58, skin='middleage_caucasian_male', seed=29, wear='mechanic', complexion=(.38, .215, .140),
        eyes='brownlight', eye_tone=.50, eye_sat=.8, brow='010', brow_rgb=(.040, .034, .030), brow_a=.95, brow_heavy=.2,
        hair=dict(comb=cropped(top=.034, side=.016, back=.020, forward=.7, across=.5, lift=.45), rgb=(.050, .046, .043), light=(.30, .29, .28), tone=two_tone(.32, .35), fall=.12, layers=layers(
            (640, .0105, 3, .0006, .60, .10, 1.), (560, .0088, 3, .0020, 1., .15, 1.)), edging=dict(count=280)),
        hairline=.004, hair_rgb=(.060, .054, .050), beard=.75, beard_rgb=(.095, .088, .082), scalp=.9, tired=.5, lines=.9, flush=1.1,
        shape=face(nose_scale_vert_incr=.4, head_oval=.6, nose_hump_incr=.45, both_eye_height2_incr=.3, both_eye_bag_incr=.25, mouth_angles_up=.4, mouth_laugh_lines_in=.35, eyebrows_angle_up=.3, neck_scale_horiz_incr=.2)),
    'designer': dict(
        light=True, sex='female', race=CA, old=.20, ideal=.35, muscle=.42, weight=.44, skin='young_caucasian_female', seed=31, wear='fleece', complexion=(.55, .345, .255),
        eyes='blue', eye_sat=.7, brow='003', brow_rgb=(.16, .11, .065), brow_a=.8, lash=.8,
        hair=dict(comb=pulled((0, .022, -.176), lift=.10), rgb=(.29, .195, .095), light=(.55, .42, .25), tone=two_tone(.32), fall=.04, cling=.7, puff=.004, tail=dict(at=(0, .022, -.176), long=.21, count=90), drape=.5, layers=layers(
            (400, .0114, 4, .0006, .70, .05, 1.), (320, .0150, 4, .0016, 1., .08, 1.)), edging=dict(count=280, long=.030, mess=.4)), gloss=1.3,
        hairline=-.002, hair_rgb=(.36, .26, .145), scalp=.8, tired=.5, lines=.15, flush=1.1,
        shape=face(head_square=.35, both_cheek_bones_incr=.4, both_eye_height2_incr=.35, both_eye_scale_incr=.15, nose_point_up=.2, mouth_angles_up=.3, eyebrows_trans_up=.2, eyebrows_angle_up=.25)),
    'standin': dict(
        light=True, sex='male', race=CA, old=.08, ideal=0., muscle=.34, weight=.40, skin='young_caucasian_male', seed=37, wear='team', complexion=(.54, .33, .245),
        eyes='ice', eye_tone=.85, brow='001', brow_rgb=(.13, .085, .050), brow_a=.85,
        hair=dict(comb=cropped(top=.048, side=.022, back=.026, forward=.45, across=.9, lift=.6), rgb=(.185, .125, .066), light=(.42, .30, .17), tone=two_tone(.22), fall=.18, layers=layers(
            (540, .0110, 3, .0008, .60, .12, 1.), (520, .0090, 4, .0026, 1., .20, 1.)), edging=dict(count=280)),
        hairline=-.002, hair_rgb=(.15, .10, .058), beard=.06, beard_rgb=(.20, .14, .09), scalp=.85, tired=.3, lines=.08, flush=1.6,
        shape=face(head_rectangular=.45, nose_scale_horiz_decr=.3, chin_width_incr=.15, both_ear_wing_incr=.35, both_eye_height2_incr=.4, both_eye_scale_incr=.2, mouth_angles_up=.3, eyebrows_trans_up=.3, eyebrows_angle_up=.5, neck_scale_horiz_decr=.2)),
    'backer': dict(
        light=True, sex='female', race=AF, old=.76, ideal=.1, muscle=.40, weight=.64, skin='old_african_female', seed=41, wear='patron', complexion=(.165, .072, .042),
        eyes='brownlight', eye_tone=.34, eye_sat=.8, brow='002', brow_rgb=(.17, .165, .16), brow_a=.8, lash=.7,
        hair=dict(comb=bob(.004), cut=level(-.118, None, rise=.010), seam=(.004,), seam_full=7., rgb=(.17, .167, .163), light=(.40, .395, .39), tone=two_tone(.45), fall=.62, cling=.55, turn=.40, puff=.010, drape=.7, root=1.1, layers=layers(
            (290, .0180, 6, .0008, .6, .03, 1.), (230, .0145, 6, .0026, .85, .045, 1.), (140, .0082, 6, .0042, 1., .07, 1.)), edging=dict(count=240, long=.020)), gloss=1.6,
        hairline=-.004, hair_rgb=(.30, .29, .285), scalp=.7, tired=.25, lines=.9, flush=.6, glasses=dict(wide=.0225, tall=.0215, square=2., thick=.0013, rgb=(.020, .016, .014)),
        shape=face(head_round=.5, both_eye_height2_incr=.3, both_cheek_bones_incr=.3, mouth_angles_up=.45, mouth_laugh_lines_in=.3, eyebrows_angle_up=.3, neck_double_incr=.2)),
})


# --- The player's driver, without the helmet: `you-a` to `you-h`, and what they share ----
def racer(sex, seed, shape, **k):
    return dict(driver=True, light=True, tris=5200, relief=768, relief_q=66, sex=sex, seed=seed, shape=face(**{**dict(both_eye_height2_incr=.3, eyebrows_angle_up=.3, mouth_angles_up=.35), **shape}), **{**dict(race=CA, old=.08, ideal=.35, muscle=.46, weight=.42, hair_rgb=(0, 0, 0), brow_rgb=(0., .80, 1.), brow_a=.85, tired=.25, lines=.12), **k})


CAST.update({
    'you-shared': dict(driver=True, light=True, race=CA, skin='young_caucasian_male', wear='bareheaded', seed=2),
    'you-a': racer('female', 71, dict(head_round=.35, nose_point_up=.45, nose_width3_incr=.15, mouth_dimples_in=.35, both_eye_scale_incr=.15, both_cheek_volume_incr=.25, chin_width_decr=.15), old=.04, skin='young_caucasian_female', complexion=(.56, .355, .265),
                   eyes='green', eye_sat=.6, brow='001', brow_a=.75, lash=.8, freckles=1., flush=1.3),
    'you-b': racer('female', 72, dict(head_oval=.45, both_cheek_bones_incr=.50, mouth_lowerlip_volume_incr=.25, neck_scale_horiz_decr=.1), race=AF, old=.10, skin='young_african_female', complexion=(.150, .066, .038),
                   eyes='brownlight', eye_tone=.36, eye_sat=.8, brow='002', brow_a=.85, lash=.95, flush=.6, dry=1.18),
    'you-c': racer('female', 73, dict(head_diamond=.35, chin_height_decr=.2, mouth_upperlip_volume_incr=.2, both_cheek_bones_incr=.2, nose_scale_horiz_decr=.1), race=AS, old=.08, skin='young_asian_female', complexion=(.50, .325, .225),
                   eyes='brownlight', eye_tone=.40, eye_sat=.8, brow='001', brow_a=.8, lash=.85, flush=.9),
    'you-d': racer('female', 74, dict(head_square=.40, nose_hump_incr=.40, nose_scale_vert_incr=.30, chin_prominent_incr=.25, mouth_scale_horiz_incr=.25, both_cheek_bones_incr=.35), race=mix(caucasian=.65, asian=.20, african=.15), old=.24, skin='young_caucasian_female2', complexion=(.340, .188, .118),
                   eyes='brownlight', eye_tone=.48, eye_sat=.8, brow='004', brow_a=.85, lash=.95, lines=.3),
    'you-e': racer('male', 75, dict(head_rectangular=.45, both_ear_wing_incr=.30, nose_scale_vert_incr=.25, nose_scale_horiz_decr=.2, mouth_scale_horiz_incr=.2, both_cheek_volume_decr=.3, both_eye_scale_incr=.12), old=.05, weight=.38, skin='young_caucasian_male', complexion=(.54, .33, .245),
                   eyes='lightblue', eye_sat=.55, eye_tone=.85, brow='010', brow_a=.8, flush=1.4),
    'you-f': racer('male', 76, dict(head_square=.40, chin_width_incr=.25, nose_width3_incr=.1, both_cheek_bones_incr=.35, neck_scale_horiz_incr=.1), race=AF, old=.14, muscle=.55, skin='young_african_male', complexion=(.120, .051, .029),
                   eyes='brownlight', eye_tone=.34, eye_sat=.8, brow='004', brow_a=.9, stubble=.45, flush=.9, dry=1.18),
    'you-g': racer('male', 77, dict(head_oval=.30, chin_height_incr=.15, both_cheek_bones_incr=.35, nose_scale_vert_incr=.15, mouth_scale_horiz_incr=.1), race=mix(asian=.85, caucasian=.15), old=.18, skin='young_asian_male', complexion=(.420, .262, .175),
                   eyes='brownlight', eye_tone=.38, eye_sat=.8, brow='004', brow_a=.9, stubble=.20, flush=.9),
    'you-h': racer('male', 78, dict(head_rectangular=.20, nose_hump_incr=.50, nose_scale_vert_incr=.30, nose_volume_incr=.15, chin_prominent_incr=.25, both_eye_height3_incr=.2, eyebrows_trans_down=.2), race=mix(caucasian=.85, african=.15), old=.26, muscle=.52, skin='young_caucasian_male2', complexion=(.375, .212, .138),
                   eyes='brownlight', eye_tone=.46, eye_sat=.8, brow='010', brow_a=.95, brow_heavy=.2, stubble=1., whiskers=dict(count=900, long=.017, lip=.75, rgb=DARK, light=PALE), lines=.3),
})


# --- The eleven who run Formula 1 teams, by the name of their picture -------------
SILVER, PEPPER, JET, SAND = (dict(rgb=(.190, .185, .180), light=(.50, .49, .48)), dict(rgb=(.050, .046, .043), light=(.30, .29, .28)), dict(rgb=(.013, .011, .011), light=(.060, .054, .054)), dict(rgb=(.200, .140, .080), light=(.44, .33, .20)))


def shaved(tone_, mm=.0075, n=1100):
    """Hair as short as clippers leave it."""
    return dict(hair=dict(comb=cropped(top=mm, side=mm * .75, back=mm * .8, lift=.9, across=.2, forward=1.), **tone_, tone=two_tone(.10), fall=0., layers=layers((n, .0062, 1, .0002, .70, .30, 1.), (n, .0054, 1, .0005, .95, .36, 1.), fine=True), edging=dict(count=380, long=.006, a=.7)), gloss=.5, hair_rgb=tuple(z * .9 for z in tone_['rgb']))


def short(tone_, light=.2, lone=1.9, **k):
    return dict(hair=dict(lone=lone, comb=cropped(**{**dict(top=.036, side=.018, back=.022, forward=.6, across=.7, lift=.45), **k}), **tone_, tone=two_tone(light, light * .5), fall=.14, layers=layers((600, .0105, 3, .0006, .60, .10, 1.), (540, .0088, 3, .0022, 1., .15, 1.)), edging=dict(count=280)), hair_rgb=tuple(z * .9 for z in tone_['rgb']))


def falling(tone_, comb, cut, light=.2, puff=.010, **k):
    return dict(hair=dict(comb=comb, cut=cut, **tone_, tone=two_tone(light), fall=.62, cling=.55, turn=.38, puff=puff, drape=.7, root=1.1, layers=layers((290, .0180, 6, .0008, .6, .03, 1.), (230, .0145, 6, .0026, .85, .045, 1.), (140, .0082, 6, .0042, 1., .07, 1.)), edging=dict(count=480, long=.024, a=.48)), gloss=1.6, hair_rgb=tuple(z * .8 for z in tone_['rgb']))


def boss(sex, seed, shape, **k):
    return dict(light=True, sex=sex, seed=seed, shape={**face(**{**dict(both_eye_height2_incr=.3, mouth_angles_up=.35, eyebrows_angle_up=.3), **shape}), **k.pop('figure', {})}, **{**dict(race=CA, ideal=.1, muscle=.42 if sex == 'male' else .40, scalp=.9, tired=.35), **k})


CAST.update({
    'mclaren': boss('male', 51, dict(chin_width_incr=.5, head_square=.55, nose_scale_horiz_incr=.3, mouth_scale_horiz_incr=.3), old=.44, weight=.60, skin='middleage_caucasian_male', wear='fleece', complexion=(.50, .305, .225),
                    eyes='blue', eye_sat=.7, brow='004', brow_rgb=(.080, .058, .042), brow_a=.8, **{**shaved(PEPPER, .0045), 'scalp': .55}, hairline=.008, beard=.35, beard_rgb=(.12, .10, .09), lines=.6, flush=1.2, glasses=dict(wide=.0245, tall=.0165, square=3.6, rgb=(.014, .015, .018))),
    'ferrari': boss('female', 52, dict(nose_hump_incr=.4, head_oval=.5, both_cheek_bones_incr=.45, nose_scale_vert_incr=.25, chin_width_decr=.3, both_eye_scale_incr=.12), old=.26, weight=.44, skin='young_caucasian_female2', wear='staff', complexion=(.50, .315, .235),
                    eyes='brownlight', eye_tone=.50, eye_sat=.8, brow='002', brow_rgb=(.022, .017, .015), brow_a=.75, lash=.95, **falling(JET, bob(.018), level(-.136, None, rise=.014), .05), lines=.2, flush=.8),
    'red-bull': boss('male', 53, dict(head_rectangular=.6, nose_scale_vert_incr=.4, nose_width1_decr=.3, chin_height_incr=.35, both_cheek_volume_decr=.45), old=.72, weight=.50, skin='old_caucasian_male', wear='agent', tie=True, suit=(.020, .021, .026), complexion=(.47, .285, .205),
                     eyes='grey', eye_tone=.8, brow='001', brow_rgb=(.16, .155, .15), brow_a=.85, hair=dict(comb=slicked(lift=.08, rise=.15), **SILVER, tone=two_tone(.3), fall=.10, cling=.5, puff=.004, layers=layers((520, .0110, 4, .0006, .60, .03, 1.), (420, .0098, 4, .0020, 1., .05, 1.)), edging=dict(count=280)),
                     gloss=1.3, hairline=.006, hair_rgb=(.20, .195, .19), beard=.15, beard_rgb=(.30, .29, .28), lines=1.0, glasses=dict(wide=.0240, tall=.0155, square=3., thick=.0008, rgb=(.16, .16, .17), shine=.2)),
    'mercedes': boss('female', 54, dict(head_rectangular=.45, chin_prominent_incr=.35, nose_point_up=.25, forehead_scale_vert_incr=.2), old=.42, weight=.44, skin='middleage_caucasian_female', wear='writer', suit=(.030, .032, .038), complexion=(.52, .325, .245),
                     eyes='bluegreen', eye_sat=.7, brow='003', brow_rgb=(.045, .038, .034), brow_a=.75, **falling(dict(rgb=(.036, .032, .031), light=(.24, .23, .225)), bob(-.034), level(-.086, None, rise=.014), .16), lines=.5, glasses=dict(wide=.0250, tall=.0175, square=3.4, thick=.0017, rgb=(.090, .012, .018))),
    'aston-martin': boss('male', 55, dict(head_round=.5, nose_volume_incr=.5, both_ear_scale_incr=.3, head_fat_incr=.35), wear_q=70, wear_n_q=70, old=.82, weight=.70, skin='old_caucasian_male', tris=4350, wear='agent', suit=(.026, .030, .028), complexion=(.52, .295, .215),
                         eyes='blue', eye_sat=.7, brow='010', brow_rgb=(.30, .29, .28), brow_a=.9, **{**shaved(SILVER, .005, 700), 'scalp': .35}, hairline=.012, beard=.6, beard_rgb=(.34, .33, .32), whiskers=dict(count=480, long=.030, lip=.45, rgb=(.30, .29, .28), light=(.62, .61, .60)), lines=1.0, flush=1.6, paint_q=66, relief_q=64),
    'williams': boss('female', 56, dict(head_round=.4, nose_point_up=.45, mouth_dimples_in=.5, nose_scale_vert_decr=.25, mouth_angles_up=.6, both_eye_scale_incr=.15), old=.16, weight=.46, skin='young_caucasian_female', wear='staff', complexion=(.55, .34, .25),
                     eyes='green', eye_sat=.6, brow='001', brow_rgb=(.070, .036, .022), brow_a=.8, lash=.85, **falling(dict(rgb=(.066, .029, .016), light=(.19, .095, .052)), bob(.012), level(-.185, None, rise=0.), .22, .008), lines=.12, flush=1.2),
    'racing-bulls': boss('male', 57, dict(chin_prominent_incr=.35, nose_width2_incr=.3, head_square=.4), wear_q=70, wear_n_q=70, race=mix(caucasian=.7, african=.3), old=.14, muscle=.55, weight=.50, skin='young_caucasian_male2', wear='agent', suit=(.018, .022, .034), complexion=(.36, .205, .135),
                         eyes='brownlight', eye_tone=.42, eye_sat=.8, brow='010', brow_rgb=(.018, .014, .012), brow_a=.9, **{**shaved(JET, .0062), 'scalp': .78, 'scalp_even': .55}, beard=.85, beard_rgb=(.026, .020, .018), whiskers=dict(count=560, long=.013, lip=.7, rgb=(.014, .011, .010), light=(.060, .045, .036)), lines=.25, paint_q=70),
    'audi': boss('female', 58, dict(head_diamond=.5, nose_scale_horiz_decr=.3, chin_height_decr=.25, mouth_upperlip_volume_incr=.3, both_eye_scale_incr=.15), old=.28, weight=.42, skin='young_caucasian_female', wear='writer', suit=(.018, .019, .022), complexion=(.57, .365, .275),
                 eyes='ice', eye_tone=.8, brow='001', brow_rgb=(.18, .125, .075), brow_a=.75, lash=.8, hair=dict(comb=pulled((0, .062, -.158), lift=.08), rgb=(.27, .185, .095), light=(.54, .41, .24), tone=two_tone(.3), fall=.03, cling=.8, puff=.003, tail=dict(at=(0, .062, -.158), knot=.034, count=150, wide=.014), layers=layers(
                     (385, .0114, 4, .0006, .70, .04, 1.), (320, .0150, 4, .0016, 1., .06, 1.)), edging=dict(count=300, long=.028, mess=.3)), gloss=1.4, hair_rgb=(.35, .25, .14), lines=.2, glasses=dict(wide=.0245, tall=.0235, square=2., thick=.0010, rgb=(.020, .018, .018))),
    'alpine': boss('male', 59, dict(head_oval=.45, nose_width3_incr=.2, both_cheek_bones_incr=.4), race=mix(african=.5, caucasian=.5), old=.22, weight=.46, skin='young_african_male', wear='fleece', complexion=(.200, .096, .056),
                   eyes='brownlight', eye_tone=.45, eye_sat=.8, brow='004', brow_rgb=(.012, .010, .009), brow_a=.95, **{**short(JET, .05, top=.034, side=.013, back=.015, forward=.6, across=.9, lift=.80), 'gloss': .8}, beard=.55, beard_rgb=(.020, .015, .013), lines=.2),
    'haas': boss('male', 60, dict(head_square=.7, head_fat_incr=.45, nose_volume_incr=.35, neck_double_incr=.4, chin_width_incr=.4), old=.60, weight=.78, skin='middleage_caucasian_male', wear='staff', complexion=(.52, .295, .210),
                 eyes='grey', brow='010', brow_rgb=(.19, .135, .085), brow_a=.9, **short(SAND, lone=1.35, top=.022, side=.010, back=.013), beard=.18, beard_rgb=(.26, .19, .12), whiskers=dict(count=420, long=.017, beard=0., lip=1., rgb=(.19, .13, .075), light=(.44, .33, .20)), lines=.7, flush=1.7),
    'cadillac': boss('female', 61, dict(head_invertedtriangular=.35, nose_width2_incr=.3, mouth_lowerlip_volume_incr=.35, both_cheek_bones_incr=.5, both_eye_scale_incr=.12), race=mix(african=.45, caucasian=.55), old=.32, weight=.48, skin='middleage_african_female', wear='writer', suit=(.050, .012, .020), complexion=(.225, .104, .062),
                     eyes='brownlight', eye_tone=.42, eye_sat=.8, brow='002', brow_rgb=(.013, .011, .010), brow_a=.8, lash=.95, **falling(JET, bob(.006), level(-.180, None, rise=0.), .05, .007), lines=.3, flush=.6),
})


# --- The press, and the one who makes a film about you -------------
CAST.update({
    'producer': dict(                                             # a face as good as the story's, clothes as light as the career's
        light='wear', sex='female', race=mix(caucasian=.62, asian=.20, african=.18), old=.32, ideal=.35, muscle=.40, weight=.46, skin='middleage_caucasian_female', seed=81, wear='maker', complexion=(.258, .134, .080),
        eyes='brownlight', eye_tone=.40, eye_sat=.8, brow='002', brow_rgb=(.012, .009, .008), brow_a=.85, lash=1.,
        hair=dict(comb=pulled((0, .088, -.132), lift=.10), rgb=(.011, .009, .009), light=(.075, .058, .050), tone=two_tone(.10), fall=.03, cling=.60, puff=.0065, drape=.4, edge=3., bare=.16, tail=dict(at=(0, .088, -.132), knot=.042, count=170, wide=.013), layers=layers(
            (520, .0130, 5, .0008, .62, .05, 1.), (460, .0110, 5, .0028, .88, .08, 1.), (150, .0080, 5, .0048, 1., .14, 1.)), edging=dict(count=640, long=.042, mess=.22),
            wisps=dict(at=[((.059, .040, -.050), 13, .165, (.10, -1, .22)), ((-.060, .036, -.054), 11, .135, (-.10, -1, .14)), ((.063, .010, -.074), 7, .110, (.10, -1, .30)), ((.044, -.046, -.142), 8, .075, (.1, -1, -.05)), ((-.030, -.050, -.150), 8, .065, (-.1, -1, -.05))])), gloss=1.2,
        hairline=-.016, hair_rgb=(.010, .008, .008), scalp=1., tired=.40, lines=.35, flush=.6, dry=1.1,
        shape=face(head_oval=.65, nose_hump_incr=.25, nose_scale_vert_incr=.10, both_eye_scale_incr=.25, both_eye_height2_incr=.35, both_cheek_bones_incr=.35, both_cheek_volume_incr=.15, mouth_lowerlip_volume_incr=.30, mouth_upperlip_volume_incr=.20, mouth_scale_horiz_incr=.10, mouth_angles_up=.50, eyebrows_angle_up=.35, chin_width_decr=.35, both_ear_wing_decr=.45, both_ear_scale_decr=.25, neck_scale_horiz_decr=.15, forehead_temple_decr=.15)),
    'tabloid': boss('male', 82, dict(head_round=.45, head_fat_incr=.55, nose_volume_incr=.45, nose_width3_incr=.25, neck_double_incr=.65, both_cheek_volume_incr=.35, both_eye_bag_incr=.55, both_eye_scale_decr=.15, mouth_laugh_lines_in=.4, mouth_upperlip_volume_decr=.25, both_ear_lobe_incr=.3), wear_q=70, wear_n_q=70, old=.60, weight=.97, muscle=.36, skin='middleage_caucasian_male', wear='agent',
                    suit=[.50, .435, .31], shirt=[.62, .27, .30], legs=[.085, .066, .047], shoes=(.060, .034, .020), crumpled=2.7, pen=[.045, .085, .30], complexion=(.54, .290, .205), eyes='blue', eye_tone=.85, eye_sat=.6, brow='010', brow_rgb=(.105, .080, .058), brow_a=.85,
                    **{**short(dict(rgb=(.150, .122, .096), light=(.27, .24, .205)), .35, top=.040, side=.020, back=.026, forward=.1, across=1.2, lift=.25), 'scalp': .85}, hairline=.013, beard=.40, beard_rgb=(.20, .175, .15), lines=.95, tired=.7, flush=2.0),
    'cub': boss('male', 83, dict(head_oval=.35, head_rectangular=.25, nose_scale_vert_incr=.20, nose_scale_horiz_decr=.15, nose_point_up=.2, chin_width_decr=.30, both_cheek_volume_decr=.45, both_ear_wing_incr=.45, both_eye_scale_incr=.22, neck_scale_horiz_decr=.35, mouth_scale_horiz_incr=.1), old=.06, weight=.28, muscle=.30, skin='young_caucasian_male2', wear='agent',
                suit=[.052, .056, .072], shirt=[.56, .60, .52], legs=[.105, .085, .058], shoes=(.16, .10, .06), loose=.017, crumpled=1.2, complexion=(.53, .325, .240), eyes='brownlight', eye_tone=.60, eye_sat=.8, brow='001', brow_rgb=(.060, .038, .024), brow_a=.85,
                **{'pass': ([.55, .06, .05], [.55, .06, .05], [('PRESS', .044, .72), ('T. WREN', .036, -.70)])}, **short(dict(rgb=(.070, .040, .023), light=(.22, .135, .080)), .22, 1.4, top=.062, side=.028, back=.032, forward=1.0, across=.8, lift=.36), hairline=-.006, beard=.05, beard_rgb=(.12, .08, .05), lines=.05, tired=.25, flush=1.4,
                glasses=dict(wide=.0265, tall=.0235, square=2.5, thick=.0017, rgb=(.020, .014, .011))),
})

# --- "Not yet": the one who drives you to the track, and the man at the bus stop -------------
CAST.update({
    'chauffeur': boss('female', 91, dict(head_square=.25, head_round=.30, head_fat_incr=.25, nose_volume_incr=.25, nose_width3_incr=.20, nose_point_up=.30, chin_width_incr=.10, both_cheek_volume_incr=.30, both_cheek_bones_incr=.2, mouth_scale_horiz_incr=.40, mouth_angles_up=.60, mouth_laugh_lines_in=.50, mouth_lowerlip_volume_incr=.2, both_eye_bag_incr=.3, both_eye_scale_incr=.10, both_eye_corner2_down=.2, neck_double_incr=.25, neck_scale_horiz_incr=.1),
                      figure={'stomach/stomach-tone-decr': .8, 'stomach/stomach-pregnant-incr': .22, 'torso/torso-vshape-decr': .5, 'torso/torso-scale-horiz-incr': .35, 'torso/torso-scale-depth-incr': .25, 'breast/female-old-averagemuscle-maxweight-mincup-averagefirmness': .8},
                      old=.64, weight=.74, muscle=.56, build=(.17, .19, .05), skin='old_caucasian_female', wear='medic', hem=-.035, complexion=(.50, .275, .195), eyes='green', eye_tone=.80, eye_sat=.55, brow='002', brow_rgb=(.120, .088, .060), brow_a=.8, lash=.9,
                      hair=dict(lone=1.35, comb=cropped(top=.088, side=.066, back=.062, part_side=-1, forward=.45, across=1.0, lift=.16, front=.14), rgb=(.128, .094, .060), light=(.31, .27, .215), tone=two_tone(.16, .35), fall=.42, cling=.35, puff=.006, layers=layers(
                          (500, .0112, 5, .0006, .60, .06, 1.), (420, .0098, 5, .0020, .85, .09, 1.), (190, .0070, 5, .0032, 1., .13, 1.04)), edging=dict(count=340)), hair_rgb=(.110, .082, .054), hairline=-.014, scalp=.95, lines=1.05, tired=.4, flush=1.7),
    'fan': boss('male', 92, dict(head_rectangular=.55, nose_volume_incr=.40, nose_hump_incr=.55, nose_scale_vert_incr=.40, nose_point_down=.2, chin_width_decr=.25, both_cheek_volume_decr=.55, both_cheek_bones_incr=.3, both_ear_scale_incr=.45, both_ear_wing_incr=.35, both_ear_lobe_incr=.4, both_eye_bag_incr=.5, both_eye_corner2_down=.35, mouth_angles_up=.15, neck_double_incr=.15),
                old=.95, weight=.50, muscle=.30, build=(.24, .26, .06, .12), skin='old_caucasian_male', wear='visitor', complexion=(.585, .385, .305), eyes='brownlight', eye_tone=.55, eye_sat=.7, brow='010', brow_rgb=(.36, .35, .33), brow_a=.9, lash=.4,
                hair=dict(lone=1.5, comb=cropped(top=.030, side=.032, back=.034, lift=.30, forward=.2, across=.3), rgb=(.300, .292, .280), light=(.58, .57, .56), tone=two_tone(.35, .2), fall=.18, puff=.006, layers=layers((400, .0112, 4, .0008, .60, .12, 1.), (340, .0094, 4, .0030, 1., .20, 1.)), edging=dict(count=220)), hair_rgb=(.40, .37, .34), hairline=(.02, .044), scalp=.22, tris=4350, paint_q=50, relief_q=56, wear_q=46, wear_n_q=58, beard=.12, beard_rgb=(.42, .41, .40), whiskers=dict(count=360, long=.021, wide=(.0060, .0105), beard=0., lip=1., rgb=(.38, .37, .355), light=(.70, .69, .68)), lines=1.35, tired=.75, flush=.55,
                glasses=dict(wide=.0265, tall=.0220, square=2.6, thick=.0010, rgb=(.30, .20, .085), shine=.2)),
})


# --- Those who listen, write it down and take the pictures. They say nothing, and nobody looks like anybody else -------------
PRESS_PASS = {'pass': ([.03, .10, .30], [.03, .10, .30], [('PRESS', .044, .72), ('ALL AREAS', .030, -.70)])}
ASH, COAL, CHESTNUT, GINGER = (dict(rgb=(.110, .098, .088), light=(.33, .31, .29)), dict(rgb=(.018, .015, .014), light=(.11, .10, .10)), dict(rgb=(.075, .040, .022), light=(.23, .13, .08)), dict(rgb=(.200, .078, .026), light=(.42, .20, .09)))
CAST.update({
    'press-a': boss('male', 91, dict(head_oval=.4, both_cheek_bones_incr=.4, nose_width3_incr=.2, chin_width_decr=.15), race=mix(asian=1.), old=.24, weight=.42, skin='young_asian_male', wear='agent', suit=[.040, .060, .100], shirt=[.60, .60, .58], legs=[.030, .031, .036], shoes=(.55, .55, .54), crumpled=1.4, **PRESS_PASS,
                    complexion=(.46, .275, .185), eyes='brown', eye_tone=.6, brow='004', brow_rgb=(.016, .013, .012), brow_a=.85, **short(JET, .06, top=.046, side=.012, back=.016, forward=.9, across=.7, lift=.6), beard=.08, beard_rgb=(.05, .045, .04), lines=.15, flush=.7, glasses=dict(wide=.0255, tall=.0215, square=2.3, thick=.0012, rgb=(.030, .028, .026))),
    'press-b': boss('female', 92, dict(head_round=.35, nose_width3_incr=.3, mouth_lowerlip_volume_incr=.35, mouth_upperlip_volume_incr=.3, both_cheek_bones_incr=.35, both_eye_scale_incr=.15), race=mix(african=.8, caucasian=.2), old=.30, weight=.56, skin='middleage_african_female', tris=4500, wear='writer', suit=[.300, .165, .035],
                    complexion=(.150, .070, .042), eyes='brownlight', eye_tone=.40, eye_sat=.8, brow='002', brow_rgb=(.010, .008, .008), brow_a=.85, lash=.95, hair=dict(comb=pulled((0, .110, -.110), lift=.10), **JET, tone=two_tone(.10), fall=.03, cling=.7, puff=.005, tail=dict(at=(0, .110, -.110), knot=.052, count=170, wide=.014), layers=layers(
                        (420, .0120, 4, .0006, .70, .05, 1.), (360, .0120, 4, .0018, 1., .08, 1.)), edging=dict(count=340, long=.022, mess=.3)), gloss=.5, hair_rgb=(.011, .009, .009), lines=.2, flush=.6),
    'press-c': boss('male', 93, dict(head_rectangular=.45, nose_hump_incr=.5, nose_scale_vert_incr=.3, both_eye_bag_incr=.4, both_ear_scale_incr=.25), old=.66, weight=.52, skin='old_caucasian_male', tris=4200, relief_q=62, paint_q=70, wear='agent', suit=[.130, .088, .052], shirt=[.33, .40, .50], legs=[.052, .050, .046], shoes=(.09, .05, .03), crumpled=2.0, wear_q=72, wear_n_q=70, **PRESS_PASS,
                    complexion=(.50, .300, .220), eyes='grey', eye_tone=.8, brow='010', brow_rgb=(.20, .19, .18), brow_a=.9, **short(SILVER, .4, 1.7, top=.052, side=.030, back=.036, forward=.3, across=1.0, lift=.35), hairline=.010, beard=.55, beard_rgb=(.34, .33, .32), whiskers=dict(count=620, long=.020, lip=.8, rgb=(.27, .26, .25), light=(.58, .57, .56)), lines=.95, flush=1.2,
                    glasses=dict(wide=.0250, tall=.0200, square=2.4, thick=.0014, rgb=(.060, .034, .016))),
    'press-d': boss('female', 94, dict(head_invertedtriangular=.4, nose_point_up=.35, both_eye_scale_incr=.18, mouth_dimples_in=.3, chin_width_decr=.3), old=.12, weight=.42, skin='young_caucasian_female', wear='writer', suit=[.050, .085, .120], complexion=(.60, .370, .285), eyes='green', eye_sat=.6, brow='001', brow_rgb=(.140, .060, .026), brow_a=.75, lash=.7,
                    **falling(GINGER, bob(.010), level(-.150, None, rise=.010), .25, .010), lines=.08, flush=1.4),
    'press-e': boss('male', 95, dict(head_square=.4, nose_width3_incr=.35, mouth_lowerlip_volume_incr=.3, chin_width_incr=.25), race=mix(african=1.), old=.20, weight=.58, muscle=.58, skin='young_african_male', wear='agent', suit=[.075, .085, .050], shirt=[.52, .50, .46], legs=[.040, .052, .085], shoes=(.50, .50, .50), crumpled=1.5, **PRESS_PASS,
                    complexion=(.130, .060, .036), eyes='brownlight', eye_tone=.40, eye_sat=.8, brow='010', brow_rgb=(.010, .008, .008), brow_a=.9, **{**shaved(JET, .0050), 'scalp': .8, 'scalp_even': .6}, beard=.8, beard_rgb=(.014, .011, .010), whiskers=dict(count=700, long=.016, lip=.8, rgb=(.012, .010, .009), light=(.055, .042, .035)), lines=.15),
    'press-f': boss('female', 96, dict(head_oval=.4, nose_scale_horiz_incr=.2, both_eye_bag_incr=.3, both_cheek_volume_incr=.25), old=.78, weight=.60, skin='old_caucasian_female', wear='writer', suit=[.085, .022, .036], complexion=(.56, .350, .270), eyes='blue', eye_tone=.8, eye_sat=.7, brow='006', brow_rgb=(.19, .175, .16), brow_a=.75, lash=.7,
                    **falling(dict(rgb=(.300, .290, .280), light=(.58, .57, .56)), bob(-.030), level(-.070, None, rise=.016), .4), lines=1.05, flush=1.0, glasses=dict(wide=.0255, tall=.0205, square=2.2, thick=.0016, rgb=(.020, .060, .090))),
    'press-g': boss('male', 97, dict(head_round=.5, head_fat_incr=.35, nose_volume_incr=.35, nose_hump_incr=.2, neck_double_incr=.35), race=mix(caucasian=.7, asian=.2, african=.1), old=.46, weight=.80, skin='middleage_caucasian_male', wear='agent', suit=[.150, .160, .175], shirt=[.060, .070, .110], legs=[.058, .052, .044], shoes=(.045, .030, .022), crumpled=2.2, wear_q=72, wear_n_q=70, **PRESS_PASS,
                    complexion=(.300, .165, .100), eyes='brown', eye_tone=.5, brow='010', brow_rgb=(.018, .015, .014), brow_a=.95, **{**short(COAL, .22, top=.034, side=.016, back=.020, forward=.4, across=1.1, lift=.3), 'scalp': .9}, hairline=.014, beard=.7, beard_rgb=(.030, .026, .024), whiskers=dict(count=460, long=.018, beard=0., lip=1., rgb=(.022, .018, .017), light=(.12, .11, .105)), lines=.6, flush=.8),
    'press-h': boss('female', 98, dict(head_diamond=.3, nose_scale_horiz_decr=.15, both_cheek_bones_incr=.3, mouth_scale_horiz_incr=.1), race=mix(asian=1.), old=.22, weight=.40, skin='young_asian_female', wear='writer', suit=[.330, .290, .230], complexion=(.53, .330, .235), eyes='brown', eye_tone=.55, brow='002', brow_rgb=(.026, .020, .017), brow_a=.7, lash=.85,
                    **falling(COAL, bob(.022), level(-.200, None, rise=0.), .06, .006), lines=.12, flush=.8),
    'press-i': boss('male', 99, dict(head_oval=.3, head_rectangular=.3, nose_scale_vert_incr=.25, both_eye_scale_incr=.12, chin_prominent_incr=.25), race=mix(caucasian=.75, african=.25), old=.12, weight=.40, skin='young_caucasian_male', wear='agent', suit=[.030, .095, .100], shirt=[.62, .60, .54], legs=[.105, .090, .068], shoes=(.55, .54, .52), crumpled=1.3, **PRESS_PASS,
                    complexion=(.420, .240, .160), eyes='brownlight', eye_tone=.55, brow='004', brow_rgb=(.028, .020, .016), brow_a=.9, hair=dict(comb=slicked(lift=.16, rise=.30), **COAL, tone=two_tone(.18), fall=.10, cling=.5, puff=.006, layers=layers((520, .0110, 4, .0006, .60, .05, 1.), (420, .0098, 4, .0024, 1., .08, 1.)), edging=dict(count=280)), gloss=1.1, hair_rgb=(.018, .015, .014),
                    beard=.5, beard_rgb=(.045, .036, .030), lines=.1),
    'press-j': boss('female', 100, dict(head_rectangular=.3, nose_scale_vert_incr=.2, chin_prominent_incr=.2, both_eye_bag_incr=.2), old=.48, weight=.46, skin='middleage_caucasian_female', wear='writer', suit=[.022, .023, .027], complexion=(.55, .340, .255), eyes='ice', eye_tone=.8, brow='003', brow_rgb=(.150, .105, .066), brow_a=.75, lash=.8,
                    hair=dict(comb=pulled((0, .040, -.158), lift=.08), rgb=(.230, .165, .095), light=(.50, .39, .25), tone=two_tone(.3), fall=.03, cling=.8, puff=.003, tail=dict(at=(0, .040, -.158), knot=.030, count=150, wide=.014), layers=layers((385, .0114, 4, .0006, .70, .04, 1.), (320, .0150, 4, .0016, 1., .06, 1.)), edging=dict(count=300, long=.028, mess=.3)), gloss=1.3, hair_rgb=(.28, .20, .12), lines=.55),
    'press-k': boss('male', 101, dict(head_square=.4, head_fat_incr=.2, nose_volume_incr=.3, both_ear_lobe_incr=.35, both_eye_bag_incr=.5), old=.80, weight=.62, skin='old_caucasian_male', wear='agent', suit=[.034, .040, .058], shirt=[.60, .56, .40], legs=[.120, .110, .092], shoes=(.08, .05, .035), crumpled=1.8, wear_q=72, wear_n_q=70, **PRESS_PASS,
                    complexion=(.55, .320, .240), eyes='blue', eye_tone=.8, eye_sat=.6, brow='010', brow_rgb=(.33, .32, .31), brow_a=.9, **{**shaved(SILVER, .005, 700), 'scalp': .30}, hairline=.014, beard=.15, beard_rgb=(.36, .35, .34), lines=1.05, flush=1.7),
    'press-l': boss('female', 102, dict(head_oval=.5, nose_hump_incr=.25, both_eye_scale_incr=.22, mouth_lowerlip_volume_incr=.2), race=mix(caucasian=.6, asian=.25, african=.15), old=.34, weight=.50, skin='middleage_caucasian_female', wear='writer', suit=[.030, .110, .066], complexion=(.285, .158, .098), eyes='brownlight', eye_tone=.42, eye_sat=.8, brow='002', brow_rgb=(.014, .011, .010), brow_a=.9, lash=1.,
                    **falling(JET, bob(.014), level(-.215, None, rise=0.), .06, .008), lines=.3, flush=.6, glasses=dict(wide=.0250, tall=.0225, square=2.1, thick=.0010, rgb=(.200, .150, .060), shine=.2)),
})

for name_ in CAST:
    if name_.startswith('press-'):
        CAST[name_]['press'] = True


# --- The one who answers your post, and the one who wrote to you -------------
CAST.update({
    'clerk': boss('male', 91, dict(head_oval=.35, both_ear_wing_incr=.35, nose_scale_vert_incr=.30, nose_point_down=.15, nose_scale_horiz_decr=.1, both_eye_bag_incr=.35, both_eye_scale_incr=.12, eyebrows_angle_up=.65, chin_height_decr=.15, both_cheek_volume_incr=.15, neck_scale_horiz_decr=.30), wear_q=66, wear_n_q=64, paint_q=74, relief_q=72, old=.26, weight=.45, muscle=.28, skin='young_caucasian_male', wear='agent',
                  suit=[.155, .058, .026], shirt=[.68, .63, .50], legs=[.052, .046, .040], tie=[.030, .085, .050], shoes=(.075, .038, .020), crumpled=2.0, pen=[.62, .36, .035], complexion=(.57, .345, .260), eyes='bluegreen', eye_tone=.85, eye_sat=.6, brow='001', brow_rgb=(.150, .068, .032), brow_a=.85,
                  **{'pass': ([.030, .085, .050], [.030, .085, .050], [('POST', .034, .72), ('N. PURDY', .042, -.70)])}, **{**short(dict(rgb=(.155, .058, .021), light=(.37, .175, .078)), .26, 1.35, top=.044, side=.022, back=.026, forward=.10, across=1.15, part_side=1, lift=.24), 'scalp': .85}, hairline=.011, beard=.16, beard_rgb=(.24, .12, .06),
                  whiskers=dict(count=420, long=.013, beard=0., lip=1., rgb=(.165, .066, .027), light=(.38, .19, .09)), lines=.40, tired=.6, flush=1.6, glasses=dict(wide=.0250, tall=.0195, square=2.4, thick=.0010, rgb=(.20, .15, .07), shine=.25)),
    'nurse': boss('female', 92, dict(head_round=.45, both_cheek_volume_incr=.35, both_cheek_bones_incr=.25, nose_point_up=.25, nose_width2_incr=.15, mouth_laugh_lines_in=.45, mouth_angles_up=.55, mouth_scale_horiz_incr=.15, both_eye_scale_incr=.12, both_eye_height2_incr=.52, eyebrows_trans_up=.25, chin_width_incr=.15, neck_double_incr=.20), old=.48, weight=.55, muscle=.38, skin='middleage_caucasian_female', wear='nurse', complexion=(.55, .315, .230),
                  **{'pass': ([.020, .036, .090], [.020, .036, .090], [('NURSE', .042, .72), ('C. DENNY', .042, -.70)])}, eyes='green', eye_tone=.95, eye_sat=.65, brow='003', brow_rgb=(.150, .100, .070), brow_a=.75, lash=.8,
                  hair=dict(comb=cropped(top=.066, side=.044, back=.046, part_side=1, forward=.30, across=1.05, lift=.32, front=.40), rgb=(.130, .092, .068), light=(.34, .315, .29), tone=two_tone(.36, .22, spread_=.05), fall=.34, wave=.55, waves=95., puff=.010, layers=layers(
                      (520, .0112, 4, .0008, .55, .10, 1.), (460, .0100, 5, .0026, 1., .15, 1.)), edging=dict(count=300)), gloss=1.2, hairline=-.006, hair_rgb=(.16, .125, .10), scalp=.9, tired=.25, lines=.95, flush=2.0),
})


class Blob:
    def __init__(self):
        self.b, self.at = [], 0

    def put(self, a):
        a = np.ascontiguousarray(a); d = a.tobytes(); r = [self.at, a.size]; d += b'\0' * (-len(d) % 4); self.b.append(d); self.at += len(d); return r


def node(cmd, job, blob, tmp):
    data, js = os.path.join(tmp, 'data'), os.path.join(tmp, 'job.json'); open(data, 'wb').write(b''.join(blob.b)); json.dump({**job, 'data': data}, open(js, 'w'))
    subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), cmd, js], check=True)


def thin(part, target, tmp, lock=None, grain=.004, uv_grain=.03, error=1., follow=(), given=None):
    """Fewer triangles, on some of the vertices it already has. `follow` are face shapes whose movement has to survive too; `given` are triangles that are settled, and which they stand for."""
    index = part.tri
    if given is not None:
        index = np.r_[index[~given[1]], given[0]]; lock = np.isin(np.arange(len(part.p)), given[0]) | (False if lock is None else lock)
    b = Blob(); att = np.c_[(part.n, part.uv, *(part.shapes[k] for k in follow))].astype('<f4')
    job = dict(name=part.name, position=b.put(part.p.astype('<f4')), attributes=b.put(att), index=b.put(index.astype('<u4')), lock=b.put((np.zeros(len(part.p)) if lock is None else lock).astype('u1')),
               stride=5 + 3 * len(follow), weights=[grain] * 3 + [uv_grain] * 2 + [1.] * 3 * len(follow), target=int(target), error=error, out=os.path.join(tmp, 'idx'))
    node('thin', job, b, tmp); tri = np.fromfile(job['out'], '<u4').reshape(-1, 3).astype(int); used, inv = np.unique(tri, return_inverse=True)
    q = Part(part.name, part.p[used], part.n[used], part.uv[used], inv.reshape(-1, 3), part.w[used], {k: d[used] for k, d in part.shapes.items()}, None if part.extra is None else part.extra[used], None if part.src is None else part.src[used])
    for k in ('rest', 'ouv'):
        if hasattr(part, k):
            setattr(q, k, getattr(part, k)[used])
    q.kept = used; return q


def lines(q, half, mid):
    """Hair as what it is: lines with a width. The game makes the ribbons again (`figure.ts`)."""
    line, side, each, at, big = [], [], [], 0, 0; sheets = []
    for m, n in q.sheets:
        P, N, U, X = (a[at:at + m * 2 * n].reshape(m, 2, n, -1).transpose(2, 0, 1, 3) for a in (q.p, q.n, q.uv, q.extra)); low = q.w[at:at + m * 2 * n, BONE['neck']].reshape(m, 2, n)[:, 0].T; at += m * 2 * n
        g = ((P[:, 0, 0] - P[:, 0, 0].min(0)) / (np.ptp(P[:, 0, 0], 0) + 1e-9) * 31).astype(int); o = np.argsort(sum(((g[:, k] >> b) & 1) << (3 * b + k) for k in range(3) for b in range(5))); P, N, U, X, low = P[o], N[o], U[o], X[o], low[o]
        sheets.append([m, n]); line.append(((P[:, :, 0] + P[:, :, 1]) / 2, X[:, :, 0, -1], U[:, :, 0, 1])); side.append(((P[:, :, 1] - P[:, :, 0]) / 2, low, unit_rows((N[:, :, 0] + N[:, :, 1]).reshape(-1, 3)).reshape(n, m, 3))); each.append((U[:, 0, :, 0], X[:, 0, 0, :2]))
    big = max(np.abs(a).max() for a, _, _ in side); r = lambda a, k, g=1: (np.round(a * k / g) * g).clip(-k, k)
    a = np.concatenate([np.c_[r((c - mid) / half, 32767, 8).reshape(-1, 3).astype('<i2').view('u1').reshape(-1, 6), r(d, 255, 4).reshape(-1, 1).astype('u1'), r(v, 255).reshape(-1, 1).astype('u1')] for c, d, v in line])
    b = np.concatenate([np.c_[r(h / big, 127, 2).reshape(-1, 3).astype('i1').view('u1'), r(l, 255, 8).reshape(-1, 1).astype('u1'), r(n_, 127, 4).reshape(-1, 3).astype('i1').view('u1'), np.zeros((h.shape[0] * h.shape[1], 1), 'u1')] for h, l, n_ in side])
    c = np.concatenate([np.c_[r(u, 65535, 16).astype('<u2').view('u1').reshape(-1, 4), r(t, 255, 4).astype('u1'), np.zeros((len(u), 2), 'u1')] for u, t in each])
    return dict(name=q.name, sheets=sheets, wide=float(big), verts=len(q.p), tris=len(q.tri)), a, b, c


def write(who, spec, parts, J, out, tmp, into=False):
    b, js = Blob(), []
    for q in parts:
        if hasattr(q, 'sheets'):
            e, *rows = lines(q, 1.1, np.array([0, .95, 0])); js.append({**e, 'ribbons': [[b.put(a.astype('u1').copy())[0], len(a)] for a in rows]}); continue
        top = np.argsort(-q.w, 1)[:, :4]; k = np.take_along_axis(q.w, top, 1); k = k / k.sum(1, keepdims=True).clip(1e-9)
        e = dict(name=q.name, position=b.put(q.p.astype('<f4')), normal=b.put(q.n.astype('<f4')), uv=b.put(q.uv.astype('<f4')), weights=b.put(k.astype('<f4')), joints=b.put(top.astype('<u4')), index=b.put(q.tri.astype('<u4')))
        if q.extra is not None:
            x = q.extra if q.extra.shape[1] == 4 else np.c_[q.extra, np.ones(len(q.p))]; e['extra'] = b.put(x.astype('<f4'))
        if q.shapes:
            e['shapes'] = {n: b.put(d.astype('<f4')) for n, d in q.shapes.items() if np.abs(d).max() > 1e-5}
        js.append(e)
    bones = [[n, -1 if par is None else BONE[par], *np.round(J[i], 5).tolist()] for i, (n, par, _, _) in enumerate(RIG)]
    node('pack', dict(half=1.1, mid=[0, .95, 0], parts=js, head=dict(bones=bones, jaw=JAW_DEG * .62, **spec.get('meta', {})), out=f'{out}/{who}.bin', into=into), b, tmp)


def fur(brows, lash, spec, tree):
    """Brows and lashes, laid on the shared picture."""
    for s in (1, -1):                                           # heavier than the data has them
        m = brows.p[:, 0] * s > 0; line = np.polyval(np.polyfit(brows.p[m, 0], brows.p[m, 1], 2), brows.p[m, 0]); brows.p[m, 1] += (brows.p[m, 1] - line) * spec.get('brow_heavy', 0.)
    if spec.get('brow_heavy'):
        brows.p = over(tree, brows.p, .0004)
    i = BROWS.index(spec['brow']); brows.uv = (brows.uv + [i % 4, i // 4]) / [4, 3]; lash.uv = (lash.uv + [3, 1]) / [4, 3]
    brows.extra = np.tile([*spec.get('brow_rgb', spec['hair_rgb']), spec.get('brow_a', .9)], (len(brows.p), 1)); lash.extra = np.tile([*spec.get('lash_rgb', (.012, .009, .008)), 1.], (len(lash.p), 1))
    lash.extra[:, 3] = np.where(lash.n[:, 1] * 0 + lash.p[:, 1] > lash.p[:, 1].mean() - .001, spec.get('lash', .8), spec.get('lash', .8) * .45 * smooth(.036, .032, np.abs(lash.p[:, 0])))
    q = brows.join(lash); q.name = 'fur'; q.p = q.p + q.n * .0004; return q


def build(who, out, quick, face_only=False):
    t0 = time.time(); spec = CAST[who]; tmp = tempfile.mkdtemp(prefix='people-')
    v, w = mould(spec) if spec.get('driver') else body(spec), weights(); M = settle(v, build=CAST['you']['build'] if spec.get('driver') else spec.get('build', (.15, .16, .05) if spec['sex'] == 'female' else (.20, .21, .06))); whole = np.array(fan(faces_of(BASE)[0])); whole = whole[(whole < CHEST).all(1)]
    J = joints(v); at = np.array([(M[NAMES.index(j.split('____')[0])] @ np.r_[J[j], 1])[:3] * .1 for _, _, j, _ in RIG])
    for s in 'LR':
        at[BONE['eye' + s]] = (M[NAMES.index('head')] @ np.r_[eye_at(v, J, s), 1])[:3] * .1
    p = skin(v, w, M) * .1; low = p[:CHEST, 1].min()
    if spec.get('driver') and 'shape' not in spec:
        return suit_and_hair(who, out, spec, v, w, M, at, low, tmp, t0)
    if spec.get('helmet'):
        return finish(who, out, spec, v, w, M, at, low, [helmet(v, w, M)], None, tmp, t0)
    skinp = head(spec, v, w, M); face_tree = tree_of((skinp.p, skinp.tri), (p, [t for t in whole if p[t].mean(0)[1] < skinp.p[:, 1].min() - .02]))
    full = skinp; skinp = thin(full, spec.get('tris', 4700 if spec.get('light') is True else 6000), tmp, lock=edges(full) & (full.p[:, 1] < at[BONE['neck'], 1] + .02), given=(full.grid, full.under), follow=('blinkL', 'blinkR', 'open', 'smileL', 'smileR', 'round'))
    small = spec.get('light') is True
    pieces = None if quick or face_only == 'hair' or spec.get('driver') else OUTFIT[spec['wear']](v, w, M, spec); locks_ = ribbons(spec, full, spec['hair'], spec.get('seed', 1)) if 'hair' in spec else None
    if face_only != 'hair':                                         # a collar darkens the neck, and a fringe the forehead
        near = tree_of((full.p, full.tri), (p, [t for t in whole if p[t].mean(0)[1] < full.p[:, 1].min() - .02]), *((q.part.p, q.part.tri[(q.part.p[q.part.tri][..., 1] > at[BONE['neck'], 1] - .25).all(1)]) for q in pieces or []))
        colour, bumps = paint_head(spec, full, skinp, near, None if locks_ is None else tree_of((locks_.p, locks_.tri))); keep(colour, f'{out}/{who}-head.webp', spec.get('paint_q', 80 if small else 88)); keep(bumps, f'{out}/{who}-head-n.webp', spec.get('relief_q', 78 if small else 74), small and (spec.get('relief', 512),) * 2)
    eye = linear(eye_picture(spec['eyes'])); g = eye.mean(-1, keepdims=True); keep(stored((g + (eye - g) * spec.get('eye_sat', 1.)) * spec.get('eye_tone', 1.)), f'{out}/{who}-eye.webp', 88)
    move_ = {k: d for k, d in shape_deltas(v, 'caucasian').items()}
    brows, lash = proxy('eyebrows_eyebrow' + spec['brow'], v, w, M, move_), proxy('eyelashes_eyelashes01', v, w, M, move_)
    if face_only:
        with open(f'{out}/{who}.bin', 'rb') as f:
            bones = json.loads(f.read(int.from_bytes(f.read(4), 'little')))['bones']
        q = [skinp, fur(brows, lash, spec, face_tree)]
        if face_only == 'hair':                                       # the hair alone, on a head that is as it was
            q = [q[1].join(edging(spec, full, spec['hair'], lambda i, u, t: np.stack([(i + u) / 4, (2 + t) / 3], 1), spec.get('seed', 1))), locks_]
        elif 'hair' in spec:
            q[1] = q[1].join(edging(spec, full, spec['hair'], lambda i, u, t: np.stack([(i + u) / 4, (2 + t) / 3], 1), spec.get('seed', 1)))
        if 'whiskers' in spec:
            j = int(face_only != 'hair'); q[j] = q[j].join(whiskers(spec, full, lambda i, u, t: np.stack([(i + u) / 4, (2 + t) / 3], 1)))
        for z in q:
            z.p = z.p + [0, bones[0][3] - at[0, 1], 0]
        write(who, spec, q, at, out, tmp, into=True); print(who, f'{time.time() - t0:.0f} s'); return
    jaws, tongue = teeth(v, w, M); mouth = jaws.join(thin(tongue, 220, tmp), cheeks(v, M, face_tree, *(tree_of((skinp.p + sum(skinp.shapes[k] for k in now), skinp.tri)) for now in (('smileL', 'smileR'), ('smileL', 'smileR', 'open'), ('wide',)))))
    parts = [skinp, eyes(v, w, M, spec), mouth, fur(brows, lash, spec, face_tree)]
    if 'hair' in spec:
        hair = spec['hair']; parts[3] = parts[3].join(edging(spec, full, hair, lambda i, u, t: np.stack([(i + u) / 4, (2 + t) / 3], 1), spec.get('seed', 1))); parts.append(locks_)
    if 'whiskers' in spec:
        parts[3] = parts[3].join(whiskers(spec, full, lambda i, u, t: np.stack([(i + u) / 4, (2 + t) / 3], 1)))
    return finish(who, out, spec, v, w, M, at, low, parts, full, tmp, t0, quick and whole, pieces)


def suit_and_hair(who, out, spec, v, w, M, at, low, tmp, t0):
    """What the eight faces share: the suit, every head of hair, and the picture of where hair grows."""
    full = head(spec, v, w, M); low = min(low, shoes('shoes02', v, w, M, ((0, 0, 0), 0.)).part.p[:, 1].min()); tile = lambda i, u, t: np.stack([(i + u) / 4, (2 + t) / 3], 1); at = at.copy(); at[:, 1] -= low
    for name, style in HAIR.items():
        q, e = ribbons(spec, full, style, 3), edging(spec, full, style, tile, 5); e.name = 'edge'
        for z in (q, e):
            z.p = z.p - [0, low, 0]
        write(f'you-hair-{name}', {}, [q, e], at, out, tmp)
    keep(tint(full), f'{out}/you-tint.webp', 70, (512, 512)); at[:, 1] += low; finish('you-open', out, spec, v, w, M, at, low, [], None, tmp, t0)


def finish(who, out, spec, v, w, M, at, low, parts, full, tmp, t0, bare=None, pieces=None):
    J, tinted = joints(v), {}
    if spec.get('driver') and parts:                              # a head for a suit that is in a file of its own
        low = min(low, shoes('shoes02', v, w, M, ((0, 0, 0), 0.)).part.p[:, 1].min())
    elif bare is not None and bare is not False:
        p = skin(v, w, M) * .1; parts.append(Part('wear', p[:CHEST], vertex_normals(p, bare)[:CHEST], np.zeros((CHEST, 2)), np.array([t for t in bare if p[t].mean(0)[1] < full.p[:, 1].min() + .02]), to_rig(w)[:CHEST]))
    else:
        pieces = pieces or OUTFIT[spec['wear']](v, w, M, spec); small = spec.get('light')
        for q in pieces:
            q.tris = int(q.tris * (.62 if small else 1.))
        for q in pieces:
            if q.hangs:
                legs = [z.part for z in pieces if not z.hangs and z.tris and z.part.w[:, [BONE['thighL'], BONE['thighR']]].sum(1).mean() > .3]; seat(q.part, legs, at); hem = q.part.p[arm_share(q.part) < .3, 1].min()
                for z in legs:                                    # what it covers draws back, so that fewer triangles do not bring it through; a notebook in a pocket (tris 0) is thinner than that, and would turn inside out
                    z.p = z.p - z.n * (.014 * smooth(hem + .02, hem + .07, z.p[:, 1]))[:, None]
        tree = tree_of(*([(full.p, full.tri)] if full else []), *((q.part.p, q.part.tri) for q in pieces)); worn, colour, bumps_, team, prints = dress(pieces, tree, tmp, thin, 1024 if small else 1536); parts.append(worn)
        keep(colour, f'{out}/{who}-wear.webp', spec.get('wear_q', 78 if small else 84), spec.get('press') and (768, 768)); keep(bumps_, f'{out}/{who}-wear-n.webp', spec.get('wear_n_q', 80 if small else 76), small and ((512, 512) if spec.get('press') else (768, 768))); tinted = {}
        if team is not None:
            keep(team, f'{out}/{who}-wear-m.webp', 90, small and (512, 1024)); tinted = dict(team=dict(top=TOP, prints=prints))
    spec['meta'] = dict(**tinted, **(dict(driver=dict(skin=[round(a / b, 4) for a, b in zip(spec['complexion'], SKIN)], stubble=spec.get('stubble', 0.))) if spec.get('driver') and 'complexion' in spec else {}), eyes=dict(r=EYE * .1, lids=[[round((h - eye_at(v, J, s)[1]) * .1, 5) for h in lids(v, J, s)] for s in 'LR']), **({'hair': dict(tone=[round(float(z), 4) for z in spec['hair']['rgb']], light=[round(float(z), 4) for z in spec['hair']['light']], gloss=spec.get('gloss', 1.))} if 'hair' in spec else {}))
    low = min(low, *(q.p[:, 1].min() for q in parts if q.name == 'wear'), low)      # on their soles, not on the feet in them
    for q in parts:
        q.p = q.p - [0, low, 0]
    at[:, 1] -= low
    write(who, spec, parts, at, out, tmp); print(who, f'{time.time() - t0:.0f} s')


if __name__ == '__main__':
    WHO, OUT = sys.argv[1], sys.argv[2].rstrip('/'); os.makedirs(OUT, exist_ok=True)
    for name in (CAST if WHO == 'all' else WHO.split(',')):
        build(name, OUT, 'head' in sys.argv[3:], 'hair' if 'hair' in sys.argv[3:] else 'face' in sys.argv[3:])
