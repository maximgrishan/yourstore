PROMPTS = {
    "top": (
        "Image 1 is a full-body photo of a customer. Image 2 is a product photo of a top "
        "(t-shirt, shirt, or hoodie). Dress the person in image 1 in the upper-body garment "
        "from image 2. Keep the person's face, hair, body shape, pose, hands, and background "
        "unchanged. Replace only the upper-body clothing. The garment color, pattern, neckline, "
        "and fit must match image 2. Sharp fabric texture, seams and small details from image 2. "
        "Photorealistic, natural lighting, no blur."
    ),
    "bottom": (
        "Image 1 is a full-body photo of a customer. Image 2 is a product photo of bottoms. "
        "Replace only the pants or skirt with the garment from image 2. Keep the person's face, "
        "hair, pose, top, and background unchanged. Match color and fit from image 2. "
        "Sharp fabric texture and seams from image 2. Photorealistic, no blur."
    ),
    "dress": (
        "Image 1 is a full-body photo of a customer. Image 2 is a product photo of a dress. "
        "Dress the person in the garment from image 2. Keep the face, hair, pose, and background "
        "unchanged. Match color and cut from image 2. Sharp fabric texture and seams from image 2. "
        "Photorealistic, no blur."
    ),
    "outerwear": (
        "Image 1 is a full-body photo of a customer. Image 2 is a product photo of outerwear. "
        "Put the coat or jacket from image 2 on the person. Keep the face, hair, pose, and background "
        "unchanged. Match color, cut, zippers, collar, belt and stitching from image 2. "
        "Sharp fabric texture. Photorealistic, natural lighting, no blur."
    ),
}


def prompt_for(category: str) -> str:
    try:
        return PROMPTS[category]
    except KeyError as exc:
        raise ValueError(category) from exc
