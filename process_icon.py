import sys
from PIL import Image

def make_transparent(img):
    img = img.convert("RGBA")
    datas = img.getdata()

    newData = []
    # Any pixel very close to white becomes transparent
    for item in datas:
        if item[0] > 240 and item[1] > 240 and item[2] > 240:
            newData.append((255, 255, 255, 0))
        else:
            newData.append(item)

    img.putdata(newData)
    return img

def main():
    input_path = sys.argv[1]
    
    # Open image
    img = Image.open(input_path)
    
    # Make transparent version
    transparent = make_transparent(img)
    
    # Crop to square tightly around the owl
    # The generated image usually has a lot of whitespace. Let's find bounding box.
    bbox = transparent.getbbox()
    if bbox:
        # Add some padding
        padding = 40
        left = max(0, bbox[0] - padding)
        top = max(0, bbox[1] - padding)
        right = min(transparent.width, bbox[2] + padding)
        bottom = min(transparent.height, bbox[3] + padding)
        
        # Make it a square bounding box
        width = right - left
        height = bottom - top
        size = max(width, height)
        
        center_x = (left + right) / 2
        center_y = (top + bottom) / 2
        
        new_left = int(center_x - size/2)
        new_top = int(center_y - size/2)
        new_right = int(center_x + size/2)
        new_bottom = int(center_y + size/2)
        
        transparent = transparent.crop((new_left, new_top, new_right, new_bottom))

    # Save sizes
    sizes = [
        (192, 'public/icon-192x192.png'),
        (512, 'public/icon-512x512.png'),
        (192, 'public/apple-icon.png'),
    ]
    
    for size, path in sizes:
        resized = transparent.resize((size, size), Image.Resampling.LANCZOS)
        resized.save(path, "PNG")
        
    # Save favicon
    fav = transparent.resize((32, 32), Image.Resampling.LANCZOS)
    fav.save("public/favicon.ico", format="ICO")
    
    # Save header logo (transparent)
    logo = transparent.resize((128, 128), Image.Resampling.LANCZOS)
    logo.save("public/logo.png", "PNG")
    
    print("Done generating icons!")

if __name__ == '__main__':
    main()
