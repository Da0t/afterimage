"""Catch photos that would be placed in the wrong part of the room.

Rooms repeat themselves: four matching chairs look like one chair seen four times.
Matching details alone cannot tell them apart, but missing details can. If two photos
truly show the same spot, most of what should be visible in both is found in both.
"""
import numpy as np

LINK_SUPPORT = .1  # share of the common view that must match to trust a pair
NEIGHBOR_SUPPORT = .04  # photos taken one after another start out more credible
STRONG_SUPPORT = .25  # the bar for a photo that has already looked doubtful
MAX_STRIKES = 3  # then the photo is left out
SEEN_SHARE = .5  # below this share of expected points, a photo's position is doubtful
SHARED_POINTS = 25  # a placed photo should share this many points with two others


def one_way_support(a, b, size_b, matches):
    """Share of a's details expected inside photo b that were matched there."""
    source = np.c_[a[matches[:, 0]], np.ones(len(matches))]
    target = b[matches[:, 1]]
    weight = np.ones(len(matches))
    for _ in range(5):  # a robust affine map is enough to say what should be in view
        w = weight[:, None]
        fit = np.linalg.lstsq(source*w, target*w, rcond=None)[0]
        weight = 1 / np.maximum(np.linalg.norm(source@fit - target, axis=1), 5)
    mapped = np.c_[a, np.ones(len(a))]@fit
    expected = np.all((mapped > 0) & (mapped < size_b), axis=1).sum()
    return len(matches) / max(expected, len(matches))


def support(a, b, size_a, size_b, matches):
    if len(matches) < 8:
        return 0.
    return min(one_way_support(a, b, size_b, matches), one_way_support(b, a, size_a, matches[:, ::-1]))


def links_to_cut(supports, order, strikes):
    """Choose pairs to ignore. supports maps (name, name) to a share from 0 to 1.

    strikes counts how often a photo has looked doubtful. Links between photos with
    different counts are what tied a misplaced group to the room, so they need more
    support each time. Links inside the group stay, so it can settle elsewhere.
    """
    cut = []
    for (a, b), value in supports.items():
        neighbors = abs(order[a]-order[b]) <= 2
        level = max(strikes.get(a, 0), strikes.get(b, 0))
        if level >= MAX_STRIKES:
            bar = 2.
        elif strikes.get(a, 0) == strikes.get(b, 0):
            bar = NEIGHBOR_SUPPORT if neighbors else LINK_SUPPORT
        elif level == 1 and neighbors:
            bar = LINK_SUPPORT
        else:
            bar = STRONG_SUPPORT
        if value < bar:
            cut.append((a, b))
    return cut


def comparisons(model):
    """Compare placed photos that look the same way from about the same place.

    Returns (names, shared, seen, expected). shared[i, j] counts points measured in
    both. Of expected[i, j] points that photo j measured and photo i should also see
    from its position, seen[i, j] were found in i.
    """
    ids = sorted(model.points3D)
    row = {point: k for k, point in enumerate(ids)}
    xyz = np.array([model.points3D[i].xyz for i in ids])
    names, views = [], []
    for image_id in model.reg_image_ids():
        image = model.image(image_id)
        camera = image.camera
        rotation = image.cam_from_world().rotation.matrix()
        found = np.zeros(len(ids), bool)
        found[[row[p.point3D_id] for p in image.points2D if p.has_point3D()]] = True
        center = image.projection_center()
        local = (xyz-center)@rotation.T
        z = local[:, 2]
        limit = np.array([camera.width, camera.height])/2/camera.mean_focal_length()
        inside = (z > 0) & np.all(np.abs(local[:, :2]) < z[:, None]*limit, axis=1)
        names.append(image.name)
        views.append((center, rotation[2], found, inside, np.median(z[found]) if found.any() else 0.))
    n = len(views)
    shared, seen, expected = (np.zeros((n, n), int) for _ in range(3))
    for i, (center, forward, found, inside, depth) in enumerate(views):
        for j, (center2, forward2, found2, _, depth2) in enumerate(views):
            if i == j:
                continue
            shared[i, j] = (found & found2).sum()
            near = np.linalg.norm(center-center2) <= .7*min(depth, depth2)
            common = inside & found2
            if near and forward@forward2 >= np.cos(np.radians(35)) and common.sum() >= 20:
                seen[i, j], expected[i, j] = (found & common).sum(), common.sum()
    return names, shared, seen, expected


def doubtful_photos(model):
    """Names of placed photos that contradict the others or barely connect to them.

    When two groups claim the same spot, both look wrong at first. Taking out the
    worst photo and judging the rest again lets the better supported group stay.
    """
    names, shared, seen, expected = comparisons(model)
    keep = np.ones(len(names), bool)
    while keep.sum() > 2:
        total = expected[:, keep].sum(axis=1)
        share = np.where(total > 0, seen[:, keep].sum(axis=1)/np.maximum(total, 1), 1.)
        second = np.sort(shared[:, keep], axis=1)[:, -2]
        # Judge contradictions first, because removing them changes the connections.
        score = np.where(keep, share, np.inf)
        worst = score.argmin()
        if score[worst] >= SEEN_SHARE:
            score = np.where(keep, second, np.inf)
            worst = score.argmin()
            if score[worst] >= SHARED_POINTS:
                break
        keep[worst] = False
    return {name for name, kept in zip(names, keep) if not kept}
