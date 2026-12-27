"""The people in the menus. All of them are made up; none is meant to be anybody."""
CA, AF, AS = {'caucasian': 1.}, {'african': 1.}, {'asian': 1.}


def mix(**k):
    return k


def face(**k):
    """Shape names with the folder left off; a trailing `_` means both sides."""
    out = {}
    for name, v in k.items():
        n = name.replace('_', '-')
        if n.startswith('both-'):
            n = n[5:]; folder = 'eyes' if n.startswith('eye-') else 'ears' if n.startswith('ear') else 'cheek'
            out[f'{folder}/l-{n}'] = v; out[f'{folder}/r-{n}'] = v
        else:
            out[f"{n.split('-')[0]}/{n}"] = v
    return out


def he(**k):
    # Shoulders of an ordinary width: the data's own idea of a man is a weightlifter.
    return {'sex': 'male', 'race': CA, 'ideal': 0., 'muscle': .38, **k}


def she(**k):
    return {'sex': 'female', 'race': CA, **k}


CAST = {
    # --- The eleven who run Formula 1 teams --------------------------------------
    'mclaren': he(old=.42, weight=.62, skin='middleage_caucasian_male', hair='shaved', colour='pepper', glasses='rect', eyes='blue', turn=16, yaw=-14, smile=.35, brow='004',
                  shape=face(chin_width_incr=.6, head_square=.6, nose_scale_horiz_incr=.3, mouth_scale_horiz_incr=.3)),
    'ferrari': she(old=.24, weight=.45, skin='young_caucasian_female2', tone=.88, hair='toigo_curled_under_bob', colour='jet', eyes='brown', turn=-14, yaw=12, smile=.45, brow='002',
                   shape=face(nose_hump_incr=.45, head_oval=.6, both_cheek_bones_incr=.5, nose_scale_vert_incr=.3, chin_width_decr=.3)),
    'red-bull': he(wear='male_elegantsuit01', old=.72, weight=.52, skin='old_caucasian_male', hair='short04', colour='silver', glasses='thin', eyes='grey', turn=12, yaw=-16, smile=.15, brow='005', brow_colour='steel',
                   shape=face(head_rectangular=.7, nose_scale_vert_incr=.4, nose_width1_decr=.3, chin_height_incr=.4, both_cheek_volume_decr=.5)),
    'mercedes': she(wear='toigo_female_suit', old=.42, weight=.44, skin='middleage_caucasian_female', hair='elvs_french_braid_variation', colour='pepper', glasses='rect', frame=(.10, .02, .03), eyes='bluegreen', turn=-10, yaw=14, smile=.3, brow='003',
                    shape=face(head_rectangular=.5, chin_prominent_incr=.4, nose_point_up=.3, forehead_scale_vert_incr=.3)),
    'aston-martin': he(wear='male_casualsuit05', old=.82, weight=.74, skin='old_caucasian_male', hair='shaved', colour='steel', beard='full', beard_mm=14, eyes='blue', turn=14, yaw=-12, smile=.4, brow='006', brow_colour='steel',
                       shape=face(head_round=.6, nose_volume_incr=.6, both_ear_scale_incr=.3, head_fat_incr=.4)),
    'williams': she(old=.12, weight=.46, skin='young_caucasian_female', hair='long01', colour='chestnut', eyes='green', turn=18, yaw=-14, smile=.65, brow='001',
                    shape=face(head_round=.5, nose_point_up=.5, mouth_dimples_in=.6, nose_scale_vert_decr=.3)),
    'racing-bulls': he(wear='male_casualsuit05', race=mix(caucasian=.7, african=.3), old=.12, muscle=.62, weight=.5, skin='young_caucasian_male2', tone=0.82, hair='shaved', colour='jet', beard='full', beard_mm=8, eyes='darkbrown', turn=-15, yaw=12, smile=.25, brow='007',
                       shape=face(chin_prominent_incr=.4, nose_width2_incr=.3, head_square=.4)),
    'audi': she(wear='toigo_female_double-breasted_suit', old=.26, weight=.42, skin='young_caucasian_female', hair='rehmanpolanski_hair_bun_brown', colour='blond', glasses='round', eyes='ice', turn=14, yaw=-12, smile=.35, brow='008', brow_colour='sand',
                shape=face(head_diamond=.6, nose_scale_horiz_decr=.3, chin_height_decr=.3, mouth_upperlip_volume_incr=.3)),
    'alpine': he(race=mix(african=.5, caucasian=.5), old=.22, weight=.48, skin='young_african_male', tone=1.75, hair='culturalibre_hair_05', colour='dark', beard='stubble', stubble=.5, eyes='brownlight', turn=-12, yaw=14, smile=.45, brow='009',
                 shape=face(head_oval=.5, nose_width3_incr=.2, both_cheek_bones_incr=.4)),
    'haas': he(old=.6, weight=.82, skin='middleage_caucasian_male', hair='crop', hair_mm=9, colour='sand', beard='moustache', beard_mm=11, eyes='grey', turn=12, yaw=-14, smile=.3, brow='010', brow_colour='sand',
               shape=face(head_square=.8, head_fat_incr=.5, nose_volume_incr=.4, neck_double_incr=.4, chin_width_incr=.5)),
    'cadillac': she(wear='toigo_female_suit', race=mix(african=.45, caucasian=.55), old=.3, weight=.5, skin='middleage_african_female', tone=1.75, hair='culturalibre_hair_01', colour='jet', eyes='brown', turn=-16, yaw=14, smile=.5, brow='011',
                    shape=face(head_invertedtriangular=.4, nose_width2_incr=.3, mouth_lowerlip_volume_incr=.4, both_cheek_bones_incr=.6)),

    # --- The four who are there the whole career ----------------------------------
    'engineer': she(headset=True, race=mix(caucasian=.75, african=.25), old=.16, weight=.46, skin='young_caucasian_female2', tone=.80, hair='ponytail01', colour='dark', eyes='brown', turn=-12, yaw=10, smile=.5, brow='012',
                    shape=face(nose_hump_incr=.25, head_oval=.4, chin_width_decr=.3, mouth_scale_horiz_incr=.3)),
    'mentor': he(old=.95, weight=.6, skin='old_caucasian_male', sat=1.0, hair='short01', colour='silver', beard='stubble', stubble=.45, eyes='lightblue', turn=14, yaw=-12, smile=.55, brow='006', brow_colour='silver', wear=['male_casualsuit05'],
                 shape=face(nose_volume_incr=.5, both_eye_bag_incr=.6, mouth_laugh_lines_in=.6, head_age_incr=.5, nose_hump_incr=.4)),
    'manager': he(old=.36, weight=.55, skin='middleage_caucasian_male', hair='culturalibre_hair_02', colour='dark', eyes='green', turn=-14, yaw=12, smile=.6, brow='004', wear=['male_elegantsuit01'],
                  shape=face(head_diamond=.5, chin_cleft_incr=.6, mouth_angles_up=.4, nose_point_width_decr=.3)),
    'journalist': she(old=.34, weight=.44, skin='middleage_caucasian_female', hair='toigo_curled_under_bob_with_bangs', colour='blond', eyes='deepblue', turn=12, yaw=-12, smile=.35, brow='002', brow_colour='sand', wear=['toigo_female_suit'],
                      shape=face(head_rectangular=.4, chin_prominent_incr=.3, nose_scale_vert_incr=.25)),

    # --- Everybody else: other teams' principals, the press room, the garage -------
    'm1': he(wear='male_casualsuit05', old=.5, weight=.58, skin='middleage_caucasian_male', tone=.86, hair='short01', colour='pepper', beard='stubble', stubble=.55, eyes='brown', turn=12, yaw=-12, smile=.3, brow='007', shape=face(nose_scale_vert_incr=.5, head_oval=.6, nose_hump_incr=.5)),
    'm2': he(old=.56, weight=.68, skin='old_caucasian_male', hair='crop', hair_mm=7, colour='sand', glasses='rect', eyes='blue', turn=-10, yaw=12, smile=.35, brow='003', brow_colour='sand', shape=face(head_round=.7, chin_height_decr=.4)),
    'm3': he(old=.14, weight=.5, skin='young_caucasian_male', hair='culturalibre_hair_05', colour='ginger', beard='full', beard_mm=6, eyes='green', turn=-15, yaw=10, smile=.5, brow='001', brow_colour='chestnut', shape=face(head_square=.4, nose_point_up=.4)),
    'm4': he(wear='male_elegantsuit01', old=.7, weight=.76, skin='old_caucasian_male', hair='none', colour='steel', beard='full', beard_mm=10, eyes='grey', turn=10, yaw=-12, smile=.25, brow='010', brow_colour='steel', shape=face(head_rectangular=.6, nose_width2_incr=.5, forehead_scale_vert_incr=.4)),
    'm5': he(race=AF, old=.4, weight=.58, skin='middleage_african_male', tone=1.45, hair='shaved', colour='jet', beard='goatee', beard_mm=6, eyes='darkbrown', turn=12, yaw=-10, smile=.45, brow='009', shape=face(head_oval=.5, both_cheek_bones_incr=.4)),
    'm6': he(wear='male_casualsuit05', race=AS, old=.36, weight=.46, skin='middleage_asian_male', hair='culturalibre_hair_02', colour='jet', glasses='thin', eyes='darkbrown', turn=-12, yaw=12, smile=.35, brow='005', shape=face(head_diamond=.4, chin_prominent_incr=.2)),
    'm7': he(wear='male_elegantsuit01', race=mix(caucasian=.6, asian=.4), old=.3, weight=.54, skin='young_caucasian_male2', tone=.72, hair='short04', colour='jet', beard='full', beard_mm=7, eyes='brown', turn=14, yaw=-10, smile=.4, brow='011', shape=face(nose_hump_incr=.5, nose_volume_incr=.3)),
    'm8': he(old=.18, weight=.44, skin='young_caucasian_male', hair='short01', colour='blond', eyes='ice', turn=-12, yaw=12, smile=.3, brow='008', brow_colour='sand', shape=face(head_rectangular=.6, nose_scale_horiz_decr=.3, chin_width_incr=.3)),
    'f1': she(old=.2, weight=.46, skin='young_caucasian_female', hair='ponytail01', colour='blond', eyes='blue', turn=12, yaw=-12, smile=.45, brow='003', brow_colour='sand', shape=face(head_square=.4, both_cheek_bones_incr=.4)),
    'f2': she(race=mix(african=.8, caucasian=.2), old=.22, weight=.5, skin='young_african_female', tone=1.6, hair='elvs_double_mh_braid', colour='jet', eyes='darkbrown', turn=-12, yaw=10, smile=.55, brow='005', shape=face(head_oval=.6, nose_scale_horiz_decr=.3)),
    'f3': she(wear='toigo_female_suit', race=AS, old=.3, weight=.42, skin='middleage_asian_female', hair='toigo_blunt_bob_with_bangs', colour='jet', eyes='darkbrown', turn=12, yaw=-10, smile=.35, brow='005', shape=face(head_round=.4)),
    'f4': she(wear='toigo_female_double-breasted_suit', old=.62, weight=.56, skin='old_caucasian_female', hair='toigo_curled_under_bob', colour='silver', glasses='round', eyes='grey', turn=-10, yaw=12, smile=.4, brow='006', brow_colour='steel', shape=face(nose_scale_vert_incr=.3, head_square=.4)),
    'f5': she(race=mix(caucasian=.6, african=.2, asian=.2), old=.24, weight=.48, skin='young_caucasian_female2', tone=.72, hair='culturalibre_hair_01', colour='dark', eyes='brown', turn=14, yaw=-12, smile=.5, brow='001', shape=face(nose_volume_incr=.2, mouth_lowerlip_volume_incr=.4)),
    'f6': she(wear='toigo_female_suit', old=.4, weight=.5, skin='middleage_caucasian_female', hair='toigo_blunt_bob', colour='ginger', eyes='green', turn=-12, yaw=12, smile=.3, brow='002', brow_colour='chestnut', shape=face(head_diamond=.5, nose_hump_incr=.3)),

    'm9': he(wear='male_elegantsuit01', old=.66, weight=.5, skin='old_caucasian_male', hair='short04', colour='steel', beard='goatee', beard_mm=7, glasses='round', eyes='blue', turn=-13, yaw=12, smile=.3, brow='006', brow_colour='steel', shape=face(head_diamond=.6, chin_height_incr=.3, nose_scale_vert_incr=.3)),
    'm10': he(race=AF, old=.62, weight=.66, skin='old_african_male', tone=1.4, hair='crop', hair_mm=6, colour='steel', beard='moustache', beard_mm=6, eyes='darkbrown', turn=12, yaw=-12, smile=.4, brow='009', shape=face(head_round=.5, nose_width2_incr=.3)),
    'm11': he(race=AS, old=.6, weight=.56, skin='old_asian_male', hair='short02', colour='pepper', eyes='darkbrown', turn=-12, yaw=12, smile=.45, brow='005', wear='male_casualsuit05', shape=face(head_square=.5, both_eye_bag_incr=.4)),
    'm12': he(race=mix(caucasian=.7, african=.3), old=.24, weight=.5, skin='young_caucasian_male2', tone=.68, hair='culturalibre_hair_05', colour='jet', beard='stubble', stubble=.6, eyes='brownlight', turn=14, yaw=-12, smile=.5, brow='011', shape=face(head_oval=.5, nose_hump_incr=.4)),
    'f7': she(race=mix(asian=.55, caucasian=.45), old=.2, weight=.44, skin='young_asian_female', hair='toigo_inverted_bob', colour='chestnut', eyes='brown', turn=-12, yaw=12, smile=.55, brow='005', wear='toigo_female_suit', shape=face(head_oval=.5, both_cheek_bones_incr=.5, chin_width_decr=.3)),
    'f8': she(wear='toigo_female_suit', old=.46, weight=.5, skin='middleage_caucasian_female', tone=.84, hair='rehmanpolanski_hair_bun_brown', colour='brown', glasses='thin', eyes='green', turn=12, yaw=-12, smile=.35, brow='003', shape=face(head_square=.4, nose_scale_horiz_incr=.2)),
    'f9': she(race=AF, old=.78, weight=.68, skin='old_african_female', tone=1.25, hair='toigo_curled_under_bob', colour='silver', glasses='round', eyes='darkbrown', turn=12, yaw=-10, smile=.55, brow='006', brow_colour='steel', wear='toigo_female_double-breasted_suit', shape=face(head_round=.5)),
    'f10': she(old=.7, weight=.54, skin='old_caucasian_female', hair='ponytail01', colour='silver', eyes='lightblue', turn=12, yaw=-12, smile=.45, brow='006', brow_colour='steel', shape=face(head_rectangular=.4, nose_hump_incr=.3)),

    # --- A driver, for the game to paint -------------------------------------------
    'driver': he(old=.1, muscle=.6, ideal=.6, weight=.46, skin='young_caucasian_male', wear='race', turn=14, yaw=-14, drop=.17, height=.72),
    'driver-raised': he(old=.1, muscle=.6, ideal=.6, weight=.46, skin='young_caucasian_male', wear='race', arms='raised', turn=6, yaw=-8, drop=-.02, height=1.16),
}
