import qrcode
import os

output_dir = "test_qrs"
if not os.path.exists(output_dir):
    os.makedirs(output_dir)

test_urls = {
    "1_direct_ip": "http://192.168.1.50/login",
    "2_typosquatting": "https://pay.g00gle.com",
    "3_insecure_http_payment": "http://store.example.com/payment/checkout",
    "4_suspicious_redirect": "https://example.com/login?redirect=http://evil.com",
    "5_prefilled_amount": "https://shop.example.com/checkout?amount=500",
    "6_phishing_keywords": "https://update-account-verification.com/login",
    "7_suspicious_tld": "https://login.example.tk",
    "8_excessive_subdomains": "https://login.secure.update.mybank.com",
    "9_url_obfuscation": "https://example.com/login@evil.com",
    "10_homograph_attack": "https://аmazon.com",  # Cyrillic 'a'
    "11_safe_url": "https://github.com/microsoft"
}

for name, url in test_urls.items():
    img = qrcode.make(url)
    filename = os.path.join(output_dir, f"{name}.png")
    img.save(filename)
    print(f"Generated {filename}")

print("All QR codes generated successfully!")
