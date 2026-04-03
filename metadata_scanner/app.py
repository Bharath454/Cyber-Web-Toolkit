import os
import sys
import stat
import mimetypes
import hashlib
import zipfile
import json
import time
from datetime import datetime
from flask import Blueprint, render_template, request, jsonify, send_file, session, redirect, url_for
from werkzeug.utils import secure_filename
from PIL import Image
from PIL.ExifTags import TAGS, GPSTAGS
import PyPDF2
import docx
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.pagesizes import letter
from fractions import Fraction
from functools import wraps

metadata_bp = Blueprint('metadata', __name__, template_folder='templates', static_folder='static')

def login_required_api(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if 'username' not in session:
            return redirect(url_for('login'))
        return f(*args, **kwargs)
    return decorated

UPLOAD_FOLDER = "uploads"
TEMP_PDF = "metadata.pdf"
if not os.path.exists(UPLOAD_FOLDER):
    os.makedirs(UPLOAD_FOLDER)

# ---------------------------------------------------------------------------
# Utility helpers
# ---------------------------------------------------------------------------

def make_serializable(obj):
    if obj is None or isinstance(obj, (bool, str)):
        return obj
    if isinstance(obj, (int, float)):
        return obj
    try:
        if hasattr(obj, 'numerator') and hasattr(obj, 'denominator'):
            if obj.denominator == 0:
                return 0
            return float(obj.numerator) / float(obj.denominator)
    except Exception:
        pass
    if isinstance(obj, bytes):
        return obj.decode(errors="ignore")
    if isinstance(obj, (list, tuple)):
        return [make_serializable(i) for i in obj]
    if isinstance(obj, dict):
        return {str(k): make_serializable(v) for k, v in obj.items()}
    try:
        return str(obj)
    except Exception:
        return "<unreadable>"


def get_file_hash(file_path):
    sha256 = hashlib.sha256()
    with open(file_path, "rb") as f:
        for chunk in iter(lambda: f.read(4096), b""):
            sha256.update(chunk)
    return sha256.hexdigest()


def format_file_size(size_bytes):
    """Human-readable file size."""
    if size_bytes < 1024:
        return f"{size_bytes} B"
    elif size_bytes < 1048576:
        return f"{size_bytes / 1024:.1f} KB"
    elif size_bytes < 1073741824:
        return f"{size_bytes / 1048576:.2f} MB"
    else:
        return f"{size_bytes / 1073741824:.2f} GB"


def get_os_metadata(file_path):
    """Extract OS-level / filesystem metadata for any file."""
    metadata = {}
    try:
        st = os.stat(file_path)
        metadata["File Name"] = os.path.basename(file_path)
        metadata["File Extension"] = os.path.splitext(file_path)[1].lower() or "(none)"
        metadata["File Size"] = format_file_size(st.st_size)
        metadata["File Size (bytes)"] = st.st_size

        # Timestamps
        metadata["Created"] = datetime.fromtimestamp(st.st_ctime).strftime("%Y-%m-%d %H:%M:%S")
        metadata["Last Modified"] = datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M:%S")
        metadata["Last Accessed"] = datetime.fromtimestamp(st.st_atime).strftime("%Y-%m-%d %H:%M:%S")

        # Permissions
        mode = st.st_mode
        perms = []
        perms.append("Read" if mode & stat.S_IRUSR else "")
        perms.append("Write" if mode & stat.S_IWUSR else "")
        perms.append("Execute" if mode & stat.S_IXUSR else "")
        metadata["Permissions"] = ", ".join(p for p in perms if p) or "None"

        # MIME type
        mime, encoding = mimetypes.guess_type(file_path)
        metadata["MIME Type"] = mime or "unknown"
        if encoding:
            metadata["Content Encoding"] = encoding
    except Exception as e:
        metadata["OS Metadata Error"] = str(e)
    return metadata


# ---------------------------------------------------------------------------
# GPS helpers (image-specific)
# ---------------------------------------------------------------------------

def extract_gps(exif):
    try:
        if "GPSInfo" not in exif:
            return None
        gps_info = {}
        for key in exif["GPSInfo"].keys():
            decode = GPSTAGS.get(key, key)
            gps_info[decode] = exif["GPSInfo"][key]

        def to_degrees(value):
            try:
                d, m, s = [float(Fraction(x)) for x in value]
                return d + m / 60 + s / 3600
            except:
                return None

        lat = lon = None
        if "GPSLatitude" in gps_info and "GPSLatitudeRef" in gps_info:
            lat = to_degrees(gps_info["GPSLatitude"])
            if gps_info["GPSLatitudeRef"].upper() == "S":
                lat = -lat

        if "GPSLongitude" in gps_info and "GPSLongitudeRef" in gps_info:
            lon = to_degrees(gps_info["GPSLongitude"])
            if gps_info["GPSLongitudeRef"].upper() == "W":
                lon = -lon

        if lat is not None and lon is not None:
            return {"Latitude": lat, "Longitude": lon}
    except:
        pass
    return None


def _parse_gps_info(gps_info):
    try:
        def to_degrees(value):
            try:
                if isinstance(value, (list, tuple)):
                    parts = []
                    for v in value:
                        if hasattr(v, 'numerator'):
                            parts.append(float(v.numerator) / float(v.denominator) if v.denominator else 0)
                        else:
                            parts.append(float(Fraction(v)))
                    d, m, s = parts
                    return d + m / 60 + s / 3600
            except:
                return None

        lat = lon = None
        if "GPSLatitude" in gps_info and "GPSLatitudeRef" in gps_info:
            lat = to_degrees(gps_info["GPSLatitude"])
            ref = gps_info["GPSLatitudeRef"]
            if isinstance(ref, bytes):
                ref = ref.decode()
            if ref.upper() == "S" and lat:
                lat = -lat

        if "GPSLongitude" in gps_info and "GPSLongitudeRef" in gps_info:
            lon = to_degrees(gps_info["GPSLongitude"])
            ref = gps_info["GPSLongitudeRef"]
            if isinstance(ref, bytes):
                ref = ref.decode()
            if ref.upper() == "W" and lon:
                lon = -lon

        if lat is not None and lon is not None:
            return {"Latitude": lat, "Longitude": lon}
    except:
        pass
    return None


def _extract_gps_exifread(tags):
    try:
        lat_tag = tags.get("GPS GPSLatitude")
        lat_ref = tags.get("GPS GPSLatitudeRef")
        lon_tag = tags.get("GPS GPSLongitude")
        lon_ref = tags.get("GPS GPSLongitudeRef")

        if not all([lat_tag, lat_ref, lon_tag, lon_ref]):
            return None

        def parse_coord(tag):
            values = tag.values
            d = float(values[0].num) / float(values[0].den) if values[0].den else 0
            m = float(values[1].num) / float(values[1].den) if values[1].den else 0
            s = float(values[2].num) / float(values[2].den) if values[2].den else 0
            return d + m / 60 + s / 3600

        lat = parse_coord(lat_tag)
        lon = parse_coord(lon_tag)
        if str(lat_ref) == "S":
            lat = -lat
        if str(lon_ref) == "W":
            lon = -lon
        return {"Latitude": lat, "Longitude": lon}
    except:
        return None


def _extract_gps_piexif(gps_dict):
    try:
        import piexif

        def to_deg(val):
            d = float(val[0][0]) / float(val[0][1]) if val[0][1] else 0
            m = float(val[1][0]) / float(val[1][1]) if val[1][1] else 0
            s = float(val[2][0]) / float(val[2][1]) if val[2][1] else 0
            return d + m / 60 + s / 3600

        lat_val = gps_dict.get(piexif.GPSIFD.GPSLatitude)
        lat_ref = gps_dict.get(piexif.GPSIFD.GPSLatitudeRef)
        lon_val = gps_dict.get(piexif.GPSIFD.GPSLongitude)
        lon_ref = gps_dict.get(piexif.GPSIFD.GPSLongitudeRef)

        if not all([lat_val, lat_ref, lon_val, lon_ref]):
            return None

        lat = to_deg(lat_val)
        lon = to_deg(lon_val)
        if isinstance(lat_ref, bytes):
            lat_ref = lat_ref.decode()
        if isinstance(lon_ref, bytes):
            lon_ref = lon_ref.decode()
        if lat_ref == "S":
            lat = -lat
        if lon_ref == "W":
            lon = -lon
        return {"Latitude": lat, "Longitude": lon}
    except:
        return None


# ---------------------------------------------------------------------------
# Per-type metadata extractors
# ---------------------------------------------------------------------------

def extract_image_metadata(file_path):
    metadata = {}
    gps_data = None

    try:
        image = Image.open(file_path)
        file_size = os.path.getsize(file_path)

        metadata["Format"] = image.format or "Unknown"
        metadata["Mode"] = image.mode
        metadata["Width"] = image.size[0]
        metadata["Height"] = image.size[1]
        metadata["Resolution"] = f"{image.size[0]} x {image.size[1]}"
        metadata["File Size"] = format_file_size(file_size)

        mode_bits = {"1": 1, "L": 8, "P": 8, "RGB": 24, "RGBA": 32, "CMYK": 32, "YCbCr": 24, "I": 32, "F": 32}
        metadata["Bit Depth"] = f"{mode_bits.get(image.mode, 'N/A')} bit"

        try:
            metadata["Animated"] = "Yes" if getattr(image, 'n_frames', 1) > 1 else "No"
            if getattr(image, 'n_frames', 1) > 1:
                metadata["Frame Count"] = image.n_frames
        except:
            pass

        try:
            exif = image._getexif()
            if exif:
                for tag_id, value in exif.items():
                    tag = TAGS.get(tag_id, tag_id)
                    if isinstance(value, bytes) and len(value) > 100:
                        continue
                    metadata[tag] = value
                gps_data = extract_gps(metadata)
        except (AttributeError, Exception):
            pass

        try:
            exif_data = image.getexif()
            if exif_data:
                for tag_id, value in exif_data.items():
                    tag = TAGS.get(tag_id, tag_id)
                    if tag not in metadata and not (isinstance(value, bytes) and len(value) > 100):
                        metadata[tag] = value
                ifd = exif_data.get_ifd(0x8825)
                if ifd and not gps_data:
                    gps_info = {}
                    for key, val in ifd.items():
                        decode = GPSTAGS.get(key, key)
                        gps_info[decode] = val
                    gps_data = _parse_gps_info(gps_info)
        except (AttributeError, Exception):
            pass

        if image.format == "PNG":
            try:
                png_info = image.info
                for key, value in png_info.items():
                    if key not in ("icc_profile", "exif") and isinstance(value, str):
                        metadata[f"PNG:{key}"] = value
            except:
                pass

        if not gps_data or len(metadata) <= 8:
            try:
                import exifread
                with open(file_path, 'rb') as f:
                    exif_tags = exifread.process_file(f, details=False)
                    if exif_tags:
                        for tag, value in exif_tags.items():
                            clean_tag = tag.split(" ")[-1] if " " in tag else tag
                            str_val = str(value)
                            if clean_tag not in metadata and len(str_val) < 500:
                                metadata[f"{clean_tag}"] = str_val
                        if not gps_data:
                            gps_data = _extract_gps_exifread(exif_tags)
            except:
                pass

        if not gps_data:
            try:
                import piexif
                exif_dict = piexif.load(file_path)
                if exif_dict.get("GPS"):
                    gps_data = _extract_gps_piexif(exif_dict["GPS"])
                if exif_dict.get("0th"):
                    for tag_id, value in exif_dict["0th"].items():
                        tag_name = piexif.TAGS["0th"].get(tag_id, {}).get("name", str(tag_id))
                        if tag_name not in metadata:
                            if isinstance(value, bytes):
                                try:
                                    metadata[tag_name] = value.decode('utf-8', errors='ignore')
                                except:
                                    pass
                            else:
                                metadata[tag_name] = value
            except:
                pass

        if gps_data:
            metadata["GPS"] = gps_data

        image.close()

    except Exception as e:
        metadata["Error"] = str(e)

    return metadata


def extract_pdf_metadata(file_path):
    metadata = {}
    try:
        with open(file_path, "rb") as f:
            reader = PyPDF2.PdfReader(f)
            info = reader.metadata
            if info:
                field_map = {
                    "/Title": "Title",
                    "/Author": "Author",
                    "/Subject": "Subject",
                    "/Creator": "Creator Application",
                    "/Producer": "PDF Producer",
                    "/CreationDate": "Creation Date",
                    "/ModDate": "Modification Date",
                    "/Keywords": "Keywords",
                }
                for raw_key, nice_key in field_map.items():
                    val = info.get(raw_key)
                    if val:
                        metadata[nice_key] = str(val)
                # Catch any extra keys
                for key, val in info.items():
                    clean = key.lstrip("/")
                    if clean not in metadata and clean not in [v for v in field_map.values()]:
                        metadata[clean] = str(val)

            metadata["Total Pages"] = len(reader.pages)
            metadata["Encrypted"] = "Yes" if reader.is_encrypted else "No"

            # Try to get page size from first page
            try:
                page = reader.pages[0]
                box = page.mediabox
                w_pt = float(box.width)
                h_pt = float(box.height)
                metadata["Page Size (points)"] = f"{w_pt:.0f} x {h_pt:.0f}"
                metadata["Page Size (inches)"] = f"{w_pt/72:.2f} x {h_pt/72:.2f}"
            except:
                pass

    except Exception as e:
        metadata["Error"] = str(e)
    return metadata


def extract_docx_metadata(file_path):
    metadata = {}
    try:
        d = docx.Document(file_path)
        props = d.core_properties
        fields = {
            "Author": props.author,
            "Title": props.title,
            "Subject": props.subject,
            "Category": props.category,
            "Keywords": props.keywords,
            "Comments": props.comments,
            "Last Modified By": props.last_modified_by,
            "Revision": props.revision,
            "Created": str(props.created) if props.created else None,
            "Modified": str(props.modified) if props.modified else None,
            "Last Printed": str(props.last_printed) if props.last_printed else None,
            "Content Status": props.content_status,
            "Language": props.language,
            "Version": props.version,
        }
        for k, v in fields.items():
            if v and str(v).strip() and str(v) != "None":
                metadata[k] = str(v)

        # Document statistics
        metadata["Paragraph Count"] = len(d.paragraphs)
        metadata["Table Count"] = len(d.tables)
        word_count = sum(len(p.text.split()) for p in d.paragraphs if p.text.strip())
        metadata["Word Count (approx)"] = word_count
        char_count = sum(len(p.text) for p in d.paragraphs)
        metadata["Character Count"] = char_count

    except Exception as e:
        metadata["Error"] = str(e)
    return metadata


def extract_pptx_metadata(file_path):
    """Extract metadata from PowerPoint .pptx files."""
    metadata = {}
    try:
        from pptx import Presentation
        prs = Presentation(file_path)
        props = prs.core_properties
        fields = {
            "Author": props.author,
            "Title": props.title,
            "Subject": props.subject,
            "Category": props.category,
            "Keywords": props.keywords,
            "Comments": props.comments,
            "Last Modified By": props.last_modified_by,
            "Revision": props.revision,
            "Created": str(props.created) if props.created else None,
            "Modified": str(props.modified) if props.modified else None,
            "Content Status": props.content_status,
            "Language": props.language,
            "Version": props.version,
        }
        for k, v in fields.items():
            if v and str(v).strip() and str(v) != "None":
                metadata[k] = str(v)

        metadata["Total Slides"] = len(prs.slides)

        # Slide dimensions
        try:
            w_emu = prs.slide_width
            h_emu = prs.slide_height
            metadata["Slide Width"] = f"{w_emu / 914400:.2f} inches"
            metadata["Slide Height"] = f"{h_emu / 914400:.2f} inches"
        except:
            pass

    except Exception as e:
        metadata["Error"] = str(e)
    return metadata


def extract_xlsx_metadata(file_path):
    """Extract metadata from Excel .xlsx files."""
    metadata = {}
    try:
        import openpyxl
        wb = openpyxl.load_workbook(file_path, read_only=True, data_only=True)
        props = wb.properties
        if props:
            fields = {
                "Author": props.creator,
                "Title": props.title,
                "Subject": props.subject,
                "Category": props.category,
                "Keywords": props.keywords,
                "Description": props.description,
                "Last Modified By": props.lastModifiedBy,
                "Created": str(props.created) if props.created else None,
                "Modified": str(props.modified) if props.modified else None,
                "Last Printed": str(props.lastPrinted) if props.lastPrinted else None,
                "Company": props.company,
                "Manager": props.manager,
                "Version": props.version,
            }
            for k, v in fields.items():
                if v and str(v).strip() and str(v) != "None":
                    metadata[k] = str(v)

        metadata["Sheet Count"] = len(wb.sheetnames)
        metadata["Sheet Names"] = ", ".join(wb.sheetnames)

        # Get row/col info from sheets
        sheet_stats = []
        for name in wb.sheetnames[:5]:  # limit to first 5 sheets
            ws = wb[name]
            sheet_stats.append(f"{name}: {ws.max_row or 0} rows × {ws.max_column or 0} cols")
        if sheet_stats:
            metadata["Sheet Dimensions"] = "; ".join(sheet_stats)

        wb.close()
    except Exception as e:
        metadata["Error"] = str(e)
    return metadata


def extract_csv_metadata(file_path):
    """Extract metadata from CSV files."""
    metadata = {}
    try:
        import csv
        with open(file_path, "r", encoding="utf-8", errors="replace") as f:
            sample = f.read(8192)
            f.seek(0)

            # Detect dialect
            try:
                dialect = csv.Sniffer().sniff(sample)
                metadata["Delimiter"] = repr(dialect.delimiter)
                metadata["Quote Character"] = repr(dialect.quotechar)
            except:
                metadata["Delimiter"] = "Could not detect"

            # Has header?
            try:
                metadata["Has Header"] = "Yes" if csv.Sniffer().has_header(sample) else "Possibly No"
            except:
                pass

            # Count rows and columns
            f.seek(0)
            reader = csv.reader(f)
            rows = 0
            cols = 0
            header = None
            for i, row in enumerate(reader):
                if i == 0:
                    header = row
                    cols = len(row)
                rows += 1
            metadata["Total Rows"] = rows
            metadata["Total Columns"] = cols
            if header:
                metadata["Column Headers"] = ", ".join(header[:20])
                if len(header) > 20:
                    metadata["Column Headers"] += f" ... (+{len(header)-20} more)"

        # Encoding detection
        metadata["Encoding"] = "UTF-8 (assumed)"
    except Exception as e:
        metadata["Error"] = str(e)
    return metadata


def extract_audio_metadata(file_path):
    """Extract metadata from audio files using mutagen."""
    metadata = {}
    try:
        from mutagen import File as MutagenFile
        from mutagen.mp3 import MP3
        from mutagen.id3 import ID3

        audio = MutagenFile(file_path)
        if audio is None:
            return {"Info": "Could not read audio metadata"}

        # Duration
        if audio.info:
            length = getattr(audio.info, 'length', None)
            if length:
                mins, secs = divmod(int(length), 60)
                hrs, mins = divmod(mins, 60)
                if hrs:
                    metadata["Duration"] = f"{hrs}h {mins}m {secs}s"
                else:
                    metadata["Duration"] = f"{mins}m {secs}s"
                metadata["Duration (seconds)"] = round(length, 2)

            bitrate = getattr(audio.info, 'bitrate', None)
            if bitrate:
                metadata["Bitrate"] = f"{bitrate // 1000} kbps"

            sample_rate = getattr(audio.info, 'sample_rate', None)
            if sample_rate:
                metadata["Sample Rate"] = f"{sample_rate} Hz"

            channels = getattr(audio.info, 'channels', None)
            if channels:
                metadata["Channels"] = f"{channels} ({'Stereo' if channels == 2 else 'Mono' if channels == 1 else str(channels) + 'ch'})"

            bits_per_sample = getattr(audio.info, 'bits_per_sample', None)
            if bits_per_sample:
                metadata["Bits Per Sample"] = bits_per_sample

        # Tags
        tag_mapping = {
            "TIT2": "Title", "TPE1": "Artist", "TALB": "Album",
            "TDRC": "Year", "TCON": "Genre", "TRCK": "Track Number",
            "TPOS": "Disc Number", "TPE2": "Album Artist",
            "TCOM": "Composer", "TENC": "Encoded By",
            "TPUB": "Publisher", "TCOP": "Copyright",
            "title": "Title", "artist": "Artist", "album": "Album",
            "date": "Year", "genre": "Genre", "tracknumber": "Track Number",
            "albumartist": "Album Artist", "composer": "Composer",
            "comment": "Comment", "encoder": "Encoder",
            "\xa9nam": "Title", "\xa9ART": "Artist", "\xa9alb": "Album",
            "\xa9day": "Year", "\xa9gen": "Genre", "\xa9cmt": "Comment",
            "\xa9wrt": "Composer", "aART": "Album Artist",
        }

        if audio.tags:
            for tag_key, nice_name in tag_mapping.items():
                if tag_key in audio.tags:
                    val = audio.tags[tag_key]
                    if isinstance(val, list):
                        val = val[0] if val else ""
                    val = str(val).strip()
                    if val and nice_name not in metadata:
                        metadata[nice_name] = val

            # Get any remaining useful tags
            for key, val in audio.tags.items():
                if isinstance(key, str) and key not in tag_mapping:
                    str_val = str(val) if not isinstance(val, list) else str(val[0]) if val else ""
                    if len(str_val) < 200 and str_val.strip():
                        clean_key = key.replace("\xa9", "").strip()
                        if clean_key and clean_key not in metadata:
                            metadata[clean_key] = str_val

        # Audio type info
        type_name = type(audio).__name__
        metadata["Audio Format"] = type_name

    except ImportError:
        metadata["Info"] = "Audio metadata extraction requires the 'mutagen' library"
    except Exception as e:
        metadata["Error"] = str(e)
    return metadata


def extract_video_metadata(file_path):
    """Extract metadata from video files using mutagen (for containers like MP4)."""
    metadata = {}
    try:
        from mutagen import File as MutagenFile

        video = MutagenFile(file_path)
        if video is not None and video.info:
            length = getattr(video.info, 'length', None)
            if length:
                mins, secs = divmod(int(length), 60)
                hrs, mins = divmod(mins, 60)
                if hrs:
                    metadata["Duration"] = f"{hrs}h {mins}m {secs}s"
                else:
                    metadata["Duration"] = f"{mins}m {secs}s"
                metadata["Duration (seconds)"] = round(length, 2)

            bitrate = getattr(video.info, 'bitrate', None)
            if bitrate:
                metadata["Bitrate"] = f"{bitrate // 1000} kbps"

            # Video-specific attributes
            for attr_name, nice_name in [
                ('codec', 'Codec'), ('channels', 'Audio Channels'),
                ('sample_rate', 'Audio Sample Rate'), ('bits_per_sample', 'Bits Per Sample'),
            ]:
                val = getattr(video.info, attr_name, None)
                if val:
                    metadata[nice_name] = val

            metadata["Container Format"] = type(video).__name__

        # Tags from video containers (MP4, etc.)
        if video and video.tags:
            tag_map = {
                "\xa9nam": "Title", "\xa9ART": "Artist", "\xa9alb": "Album",
                "\xa9day": "Year", "\xa9gen": "Genre", "\xa9cmt": "Comment",
                "\xa9too": "Encoding Tool", "\xa9wrt": "Writer",
                "desc": "Description", "ldes": "Long Description",
                "tvsh": "TV Show", "tvsn": "Season", "tves": "Episode",
            }
            for tag_key, nice_name in tag_map.items():
                if tag_key in video.tags:
                    val = video.tags[tag_key]
                    if isinstance(val, list):
                        val = val[0] if val else ""
                    metadata[nice_name] = str(val)

    except ImportError:
        metadata["Info"] = "Video metadata extraction requires the 'mutagen' library"
    except Exception as e:
        # Mutagen may not support all video formats; that's OK
        metadata["Info"] = f"Limited metadata available for this video format"

    # Always try to get basic file info
    try:
        file_size = os.path.getsize(file_path)
        metadata["File Size"] = format_file_size(file_size)
    except:
        pass

    return metadata


def extract_zip_metadata(file_path):
    """Extract metadata from ZIP archives."""
    metadata = {}
    try:
        with zipfile.ZipFile(file_path, 'r') as zf:
            infos = zf.infolist()
            metadata["Total Files"] = len(infos)

            total_compressed = 0
            total_uncompressed = 0
            file_types = {}

            for info in infos:
                total_compressed += info.compress_size
                total_uncompressed += info.file_size
                ext = os.path.splitext(info.filename)[1].lower() or "(no ext)"
                file_types[ext] = file_types.get(ext, 0) + 1

            metadata["Compressed Size"] = format_file_size(total_compressed)
            metadata["Uncompressed Size"] = format_file_size(total_uncompressed)
            if total_uncompressed > 0:
                ratio = (1 - total_compressed / total_uncompressed) * 100
                metadata["Compression Ratio"] = f"{ratio:.1f}%"

            # File type breakdown (top 10)
            sorted_types = sorted(file_types.items(), key=lambda x: x[1], reverse=True)[:10]
            metadata["File Types"] = ", ".join(f"{ext} ({count})" for ext, count in sorted_types)

            # Comment
            if zf.comment:
                metadata["Archive Comment"] = zf.comment.decode(errors="ignore")

            # List first 15 files
            file_list = [info.filename for info in infos[:15]]
            metadata["Contents Preview"] = ", ".join(file_list)
            if len(infos) > 15:
                metadata["Contents Preview"] += f" ... (+{len(infos)-15} more)"

    except Exception as e:
        metadata["Error"] = str(e)
    return metadata


def extract_text_metadata(file_path):
    """Extract metadata from text/code files."""
    metadata = {}
    try:
        file_size = os.path.getsize(file_path)

        # Try to detect encoding
        encoding = "utf-8"
        try:
            with open(file_path, "rb") as f:
                raw = f.read(min(file_size, 8192))
                # Check for BOM
                if raw.startswith(b'\xff\xfe'):
                    encoding = "utf-16-le"
                elif raw.startswith(b'\xfe\xff'):
                    encoding = "utf-16-be"
                elif raw.startswith(b'\xef\xbb\xbf'):
                    encoding = "utf-8-sig"
        except:
            pass

        metadata["Detected Encoding"] = encoding

        with open(file_path, "r", encoding=encoding, errors="replace") as f:
            content = f.read()

        lines = content.splitlines()
        metadata["Total Lines"] = len(lines)
        metadata["Total Characters"] = len(content)
        words = content.split()
        metadata["Total Words"] = len(words)

        # Non-empty lines
        non_empty = [l for l in lines if l.strip()]
        metadata["Non-Empty Lines"] = len(non_empty)

        # Line ending detection
        with open(file_path, "rb") as f:
            raw_content = f.read(min(file_size, 16384))
        if b'\r\n' in raw_content:
            metadata["Line Endings"] = "CRLF (Windows)"
        elif b'\r' in raw_content:
            metadata["Line Endings"] = "CR (Old Mac)"
        elif b'\n' in raw_content:
            metadata["Line Endings"] = "LF (Unix/Mac)"
        else:
            metadata["Line Endings"] = "None detected"

        # Average line length
        if lines:
            avg_len = sum(len(l) for l in lines) / len(lines)
            metadata["Avg Line Length"] = f"{avg_len:.1f} characters"
            metadata["Max Line Length"] = max(len(l) for l in lines)

        # Language detection hint from extension
        ext = os.path.splitext(file_path)[1].lower()
        lang_map = {
            ".py": "Python", ".js": "JavaScript", ".ts": "TypeScript",
            ".html": "HTML", ".htm": "HTML", ".css": "CSS",
            ".java": "Java", ".cpp": "C++", ".c": "C",
            ".cs": "C#", ".rb": "Ruby", ".go": "Go",
            ".rs": "Rust", ".php": "PHP", ".swift": "Swift",
            ".kt": "Kotlin", ".r": "R", ".sql": "SQL",
            ".sh": "Shell Script", ".bat": "Batch Script",
            ".ps1": "PowerShell", ".md": "Markdown",
            ".xml": "XML", ".json": "JSON", ".yaml": "YAML",
            ".yml": "YAML", ".toml": "TOML", ".ini": "INI",
            ".cfg": "Config", ".log": "Log File",
            ".txt": "Plain Text", ".rtf": "Rich Text",
            ".tex": "LaTeX", ".csv": "CSV",
        }
        if ext in lang_map:
            metadata["Language / Type"] = lang_map[ext]

    except Exception as e:
        metadata["Error"] = str(e)
    return metadata


def extract_json_metadata(file_path):
    """Extract metadata from JSON files."""
    metadata = {}
    try:
        with open(file_path, "r", encoding="utf-8", errors="replace") as f:
            content = f.read()

        data = json.loads(content)
        metadata["Valid JSON"] = "Yes"

        if isinstance(data, dict):
            metadata["Structure"] = "Object (dictionary)"
            metadata["Top-Level Keys"] = len(data)
            keys_preview = list(data.keys())[:15]
            metadata["Keys Preview"] = ", ".join(str(k) for k in keys_preview)
            if len(data) > 15:
                metadata["Keys Preview"] += f" ... (+{len(data)-15} more)"
        elif isinstance(data, list):
            metadata["Structure"] = "Array (list)"
            metadata["Array Length"] = len(data)
            if data:
                metadata["First Item Type"] = type(data[0]).__name__
        else:
            metadata["Structure"] = type(data).__name__
            metadata["Value"] = str(data)[:200]

        metadata["File Characters"] = len(content)
        metadata["Total Lines"] = content.count('\n') + 1

    except json.JSONDecodeError as e:
        metadata["Valid JSON"] = "No"
        metadata["Parse Error"] = str(e)
        # Fall back to text metadata
        text_meta = extract_text_metadata(file_path)
        metadata.update(text_meta)
    except Exception as e:
        metadata["Error"] = str(e)
    return metadata


# ---------------------------------------------------------------------------
# File categorization
# ---------------------------------------------------------------------------

IMAGE_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.gif', '.bmp', '.tiff', '.tif', '.webp', '.ico', '.svg', '.heic', '.heif', '.raw', '.cr2', '.nef', '.arw'}
AUDIO_EXTENSIONS = {'.mp3', '.wav', '.flac', '.aac', '.ogg', '.wma', '.m4a', '.opus', '.aiff', '.ape', '.alac'}
VIDEO_EXTENSIONS = {'.mp4', '.avi', '.mkv', '.mov', '.wmv', '.flv', '.webm', '.m4v', '.mpeg', '.mpg', '.3gp', '.ts'}
ARCHIVE_EXTENSIONS = {'.zip', '.rar', '.7z', '.tar', '.gz', '.bz2', '.xz', '.tar.gz', '.tgz'}
TEXT_EXTENSIONS = {
    '.txt', '.md', '.rst', '.log', '.ini', '.cfg', '.conf', '.toml', '.yaml', '.yml',
    '.py', '.js', '.ts', '.jsx', '.tsx', '.html', '.htm', '.css', '.scss', '.sass', '.less',
    '.java', '.cpp', '.c', '.h', '.hpp', '.cs', '.rb', '.go', '.rs', '.php', '.swift',
    '.kt', '.r', '.sql', '.sh', '.bat', '.ps1', '.tex', '.rtf', '.xml',
    '.vue', '.svelte', '.dart',
}


def get_file_category(file_path):
    """Determine the category of a file."""
    ext = os.path.splitext(file_path)[1].lower()
    mime, _ = mimetypes.guess_type(file_path)

    if ext in IMAGE_EXTENSIONS or (mime and mime.startswith("image/")):
        return "image"
    if ext == ".pdf" or (mime and "pdf" in (mime or "")):
        return "pdf"
    if ext == ".docx":
        return "docx"
    if ext == ".pptx":
        return "pptx"
    if ext in {".xlsx", ".xls"}:
        return "spreadsheet"
    if ext == ".csv":
        return "csv"
    if ext == ".json":
        return "json"
    if ext in AUDIO_EXTENSIONS or (mime and mime.startswith("audio/")):
        return "audio"
    if ext in VIDEO_EXTENSIONS or (mime and mime.startswith("video/")):
        return "video"
    if ext == ".zip":
        return "archive"
    if ext in ARCHIVE_EXTENSIONS:
        return "archive_other"
    if ext in TEXT_EXTENSIONS or (mime and mime.startswith("text/")):
        return "text"

    # Try to detect if it's a text file by reading first bytes
    try:
        with open(file_path, "rb") as f:
            sample = f.read(512)
            # Check if it looks like text (no null bytes, mostly printable)
            if b'\x00' not in sample:
                try:
                    sample.decode("utf-8")
                    return "text"
                except UnicodeDecodeError:
                    pass
    except:
        pass

    return "generic"


# ---------------------------------------------------------------------------
# Main process_file dispatcher
# ---------------------------------------------------------------------------

def process_file(file_path):
    try:
        file = os.path.basename(file_path)
        file_type, _ = mimetypes.guess_type(file_path)
        file_hash = get_file_hash(file_path)
        category = get_file_category(file_path)

        # Always get OS-level metadata
        os_meta = get_os_metadata(file_path)

        # Get type-specific metadata
        if category == "image":
            type_meta = extract_image_metadata(file_path)
        elif category == "pdf":
            type_meta = extract_pdf_metadata(file_path)
        elif category == "docx":
            type_meta = extract_docx_metadata(file_path)
        elif category == "pptx":
            type_meta = extract_pptx_metadata(file_path)
        elif category == "spreadsheet":
            type_meta = extract_xlsx_metadata(file_path)
        elif category == "csv":
            type_meta = extract_csv_metadata(file_path)
        elif category == "json":
            type_meta = extract_json_metadata(file_path)
        elif category == "audio":
            type_meta = extract_audio_metadata(file_path)
        elif category == "video":
            type_meta = extract_video_metadata(file_path)
        elif category == "archive":
            type_meta = extract_zip_metadata(file_path)
        elif category == "archive_other":
            type_meta = {"Info": "Archive detected. Detailed extraction is supported for ZIP files. Other archive formats show basic file info."}
        elif category == "text":
            type_meta = extract_text_metadata(file_path)
        else:
            type_meta = {"Info": "No specialized extractor for this file type. Showing general file system metadata."}

        return {
            "File": file,
            "Path": file_path,
            "Type": file_type,
            "Category": category,
            "Hash": file_hash,
            "FileInfo": make_serializable(os_meta),
            "Metadata": make_serializable(type_meta)
        }
    except Exception as e:
        return {
            "File": os.path.basename(file_path),
            "Path": file_path,
            "Type": "unknown",
            "Category": "generic",
            "Hash": "",
            "FileInfo": {},
            "Metadata": {"Error": f"Failed to process file: {str(e)}"}
        }


# ---------------------------------------------------------------------------
# PDF report generation
# ---------------------------------------------------------------------------

def generate_pdf(data):
    doc = SimpleDocTemplate(TEMP_PDF, pagesize=letter)
    styles = getSampleStyleSheet()
    story = []

    story.append(Paragraph("<b>Metadata Report</b>", styles["Title"]))
    story.append(Spacer(1, 20))

    # File info
    if "FileInfo" in data:
        story.append(Paragraph("<b>File System Info:</b>", styles["Heading2"]))
        for k, v in data["FileInfo"].items():
            story.append(Paragraph(f"{k}: {v}", styles["BodyText"]))
            story.append(Spacer(1, 4))

    story.append(Spacer(1, 10))

    # Metadata details
    story.append(Paragraph("<b>Metadata Details:</b>", styles["Heading2"]))
    meta = data.get("Metadata", {})
    for k, v in meta.items():
        display_v = v if not isinstance(v, dict) else json.dumps(v)
        story.append(Paragraph(f"{k}: {display_v}", styles["BodyText"]))
        story.append(Spacer(1, 6))

    doc.build(story)
    return TEMP_PDF


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@metadata_bp.route("/metadata_scanner", methods=["GET", "POST"])
@login_required_api
def metadata_index():
    result = None
    if request.method == "POST":
        file = request.files.get("file")
        if file:
            filename = secure_filename(file.filename)
            save_path = os.path.join(UPLOAD_FOLDER, filename)
            file.save(save_path)
            result = process_file(save_path)
    return render_template("metadata.html")


@metadata_bp.route("/upload", methods=["POST"])
@login_required_api
def upload_file():
    try:
        if "file" not in request.files:
            return jsonify({"error": "No file uploaded"}), 400

        file = request.files["file"]
        if not file.filename:
            return jsonify({"error": "No file selected"}), 400

        filename = secure_filename(file.filename)
        if not filename:
            filename = "uploaded_file"

        if not os.path.exists(UPLOAD_FOLDER):
            os.makedirs(UPLOAD_FOLDER)
        save_path = os.path.join(UPLOAD_FOLDER, filename)
        file.save(save_path)

        result = process_file(save_path)
        return jsonify(result)
    except Exception as e:
        return jsonify({"File": "", "Metadata": {"Error": f"Server error: {str(e)}"}}), 500


@metadata_bp.route("/download-pdf", methods=["POST"])
def download_pdf_route():
    data = request.json
    pdf_path = generate_pdf(data)
    return send_file(pdf_path, as_attachment=True)
