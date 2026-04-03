from flask import Blueprint, render_template, request, jsonify, session, redirect, url_for
from flask_cors import CORS
import re
from urllib.parse import urlparse, parse_qs
from functools import wraps

qr_bp = Blueprint('qr', __name__, template_folder='templates', static_folder='static')
CORS(qr_bp)

def login_required_api(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if 'username' not in session:
            return redirect(url_for('login'))
        return f(*args, **kwargs)
    return decorated

KNOWN_BRANDS = {
    'google': 'google.com',
    'facebook': 'facebook.com',
    'amazon': 'amazon.com',
    'paypal': 'paypal.com',
    'paytm': 'paytm.com',
    'phonepe': 'phonepe.com',
    'gpay': 'pay.google.com',
    'whatsapp': 'whatsapp.com',
    'instagram': 'instagram.com',
    'twitter': 'twitter.com',
    'linkedin': 'linkedin.com',
    'microsoft': 'microsoft.com',
    'apple': 'apple.com',
    'sbi': 'onlinesbi.sbi',
    'hdfc': 'hdfcbank.com',
    'icici': 'icicibank.com',
    'axis': 'axisbank.com',
    'kotak': 'kotak.com',
}

PHISHING_KEYWORDS = [
    'login', 'signin', 'account', 'verify', 'secure', 'update',
    'confirm', 'banking', 'password', 'suspend', 'limited',
    'unusual', 'click', 'urgent', 'immediately'
]

SUSPICIOUS_TLDS = [
    '.tk', '.ml', '.ga', '.cf', '.gq', '.xyz', '.top', '.work',
    '.date', '.racing', '.download', '.stream', '.trade', '.accountant'
]

PAYMENT_KEYWORDS = [
    'pay', 'payment', 'upi', 'wallet', 'transfer',
    'amount', 'money', 'bank'
]

@qr_bp.route('/')
@login_required_api
def index():
    return render_template('qr.html')

def check_ip_address(url):
    parsed = urlparse(url)
    hostname = parsed.hostname or parsed.netloc
    ip_pattern = r'^(\d{1,3}\.){3}\d{1,3}$'
    if re.match(ip_pattern, hostname):
        return {'type': 'Direct IP Address', 'description': f'URL uses IP ({hostname}) instead of domain.', 'severity': 'high'}
    return None

def levenshtein_distance(s1, s2):
    if len(s1) < len(s2):
        return levenshtein_distance(s2, s1)
    if len(s2) == 0:
        return len(s1)
    previous_row = range(len(s2) + 1)
    for i, c1 in enumerate(s1):
        current_row = [i + 1]
        for j, c2 in enumerate(s2):
            insertions = previous_row[j + 1] + 1
            deletions = current_row[j] + 1
            substitutions = previous_row[j] + (c1 != c2)
            current_row.append(min(insertions, deletions, substitutions))
        previous_row = current_row
    return previous_row[-1]

def check_typosquatting(url):
    parsed = urlparse(url)
    hostname = (parsed.hostname or parsed.netloc).lower()
    for brand, legitimate in KNOWN_BRANDS.items():
        if brand in hostname and legitimate not in hostname:
            distance = levenshtein_distance(hostname, legitimate)
            if 1 <= distance <= 3:
                return {'type': 'Typosquatting Detected', 'description': f'Domain "{hostname}" mimics "{legitimate}".', 'severity': 'critical'}
    return None

def check_http_security(url):
    parsed = urlparse(url)
    if parsed.scheme == 'http':
        for keyword in PAYMENT_KEYWORDS:
            if keyword in parsed.netloc.lower() or keyword in parsed.path.lower():
                return {'type': 'Insecure HTTP Payment Page', 'description': 'Payment-related page using HTTP.', 'severity': 'critical'}
    return None

def check_suspicious_redirects(url):
    parsed = urlparse(url)
    query_params = parse_qs(parsed.query)
    redirect_params = ['redirect', 'return', 'next', 'url', 'goto', 'continue']
    for param in redirect_params:
        if param in query_params:
            return {'type': 'Suspicious Redirect', 'description': f'Redirect parameter "{param}" found.', 'severity': 'high'}
    return None

def check_prefilled_amounts(url):
    parsed = urlparse(url)
    query_params = parse_qs(parsed.query)
    for param in ['amount', 'price', 'total']:
        if param in query_params:
            return {'type': 'Pre-filled Payment Amount', 'description': 'QR contains predefined payment amount.', 'severity': 'medium'}
    return None

def check_phishing_keywords(url):
    parsed = urlparse(url)
    hostname = (parsed.hostname or parsed.netloc).lower()
    found = [kw for kw in PHISHING_KEYWORDS if kw in hostname or kw in parsed.path.lower()]
    if len(found) >= 2:
        return {'type': 'Phishing Keywords', 'description': f'Suspicious keywords detected: {", ".join(found)}', 'severity': 'high'}
    return None

def check_suspicious_tld(url):
    parsed = urlparse(url)
    hostname = parsed.hostname or parsed.netloc
    for tld in SUSPICIOUS_TLDS:
        if hostname.endswith(tld):
            return {'type': 'Suspicious TLD', 'description': f'Domain uses risky TLD {tld}', 'severity': 'medium'}
    return None

def check_excessive_subdomains(url):
    parsed = urlparse(url)
    hostname = parsed.hostname or parsed.netloc
    if hostname.count('.') >= 3:
        return {'type': 'Excessive Subdomains', 'description': 'Too many subdomains used to confuse users.', 'severity': 'medium'}
    return None

def check_url_obfuscation(url):
    for char in ['@', '%2F', '%3F', '..']:
        if char in url:
            return {'type': 'URL Obfuscation', 'description': f'Obfuscation pattern "{char}" found.', 'severity': 'high'}
    return None

def check_homograph_attack(url):
    parsed = urlparse(url)
    hostname = parsed.hostname or parsed.netloc
    for char in ['\u0456', '\u0430', '\u043e', '\u0435', '\u0440', '\u0441', '\u0443', '\u0445']:
        if char in hostname:
            return {'type': 'Homograph Attack', 'description': 'Unicode characters detected in domain.', 'severity': 'critical'}
    return None

def analyze_url(url):
    threats = []
    checks = [
        check_ip_address,
        check_typosquatting,
        check_http_security,
        check_suspicious_redirects,
        check_prefilled_amounts,
        check_phishing_keywords,
        check_suspicious_tld,
        check_excessive_subdomains,
        check_url_obfuscation,
        check_homograph_attack
    ]
    for check in checks:
        result = check(url)
        if result:
            threats.append(result)

    risk_level = 'safe'
    severities = [t['severity'] for t in threats]
    if 'critical' in severities:
        risk_level = 'critical'
    elif 'high' in severities:
        risk_level = 'high'
    elif 'medium' in severities:
        risk_level = 'medium'
    elif threats:
        risk_level = 'low'

    recommendations = ['Always verify the source before scanning QR codes.']

    return {'url': url, 'risk_level': risk_level, 'threats': threats, 'recommendations': recommendations}

@qr_bp.route('/analyze', methods=['POST'])
def analyze():
    data = request.get_json()
    url = data.get('url', '')
    if not url.startswith('http'):
        url = 'http://' + url
    return jsonify(analyze_url(url))

@qr_bp.route('/health')
def health():
    return jsonify({'status': 'ok'})
