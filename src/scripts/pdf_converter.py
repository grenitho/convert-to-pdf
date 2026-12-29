import sys
import os
import re
import pdfplumber
from pdf2docx import Converter
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill

def has_digital_text(pdf_path):
    try:
        with pdfplumber.open(pdf_path) as pdf:
            for page in pdf.pages[:5]:
                txt = page.extract_text() or ""
                if len(txt.strip()) >= 15:
                    return True
        return False
    except Exception:
        return False

def parse_excel_cell(val):
    if val is None:
        return ""
    text = str(val).strip()
    if not text:
        return ""
    # Cek format angka murni atau ribuan (contoh: 1.500.000 atau 1,500.50)
    cleaned = re.sub(r'^[Rp$\s]+', '', text)
    if re.match(r'^-?\d{1,3}(\.\d{3})+$', cleaned):
        try:
            return int(cleaned.replace('.', ''))
        except ValueError:
            pass
    if re.match(r'^-?\d+(\.\d+)?$', cleaned):
        try:
            return float(cleaned) if '.' in cleaned else int(cleaned)
        except ValueError:
            pass
    return text

def convert_to_docx(input_path, output_path):
    if not has_digital_text(input_path):
        print("ERR_SCANNED_PDF: Dokumen PDF ini terdeteksi sebagai hasil scan/gambar dan tidak mengandung teks digital.", file=sys.stderr)
        sys.exit(2)
    cv = Converter(input_path)
    try:
        cv.convert(output_path, start=0, end=None)
    finally:
        cv.close()

def convert_to_xlsx(input_path, output_path):
    if not has_digital_text(input_path):
        print("ERR_SCANNED_PDF: Dokumen PDF ini terdeteksi sebagai hasil scan/gambar dan tidak mengandung teks digital.", file=sys.stderr)
        sys.exit(2)

    wb = Workbook()
    # Hapus sheet default setelah sheet baru dibuat
    default_sheet = wb.active
    extracted_any = False

    header_fill = PatternFill(start_color="EEF2FF", end_color="EEF2FF", fill_type="solid")
    header_font = Font(bold=True)

    with pdfplumber.open(input_path) as pdf:
        for idx, page in enumerate(pdf.pages, start=1):
            tables = page.extract_tables()
            ws = wb.create_sheet(title=f"Halaman_{idx}")

            if tables:
                extracted_any = True
                current_row = 1
                for table in tables:
                    for r_idx, row in enumerate(table):
                        if not any(cell and str(cell).strip() for cell in row):
                            continue
                        for c_idx, cell in enumerate(row, start=1):
                            parsed = parse_excel_cell(cell)
                            xl_cell = ws.cell(row=current_row, column=c_idx, value=parsed)
                            xl_cell.alignment = Alignment(vertical="center", wrap_text=True)
                            if r_idx == 0:
                                xl_cell.fill = header_fill
                                xl_cell.font = header_font
                        current_row += 1
                    current_row += 1  # Spasi 1 baris antar tabel
            else:
                # Fallback jika halaman tidak memiliki garis tabel: pisah baris teks
                raw_text = page.extract_text() or ""
                lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
                if lines:
                    extracted_any = True
                    for r_idx, line in enumerate(lines, start=1):
                        cols = re.split(r'\s{2,}|\t+', line)
                        for c_idx, val in enumerate(cols, start=1):
                            ws.cell(row=r_idx, column=c_idx, value=parse_excel_cell(val))

            # Auto-fit lebar kolom dasar
            for col in ws.columns:
                max_len = 0
                col_letter = col[0].column_letter
                for cell in col:
                    val_str = str(cell.value or "")
                    if len(val_str) > max_len:
                        max_len = len(val_str)
                ws.column_dimensions[col_letter].width = min(max(max_len + 3, 12), 45)

    if not extracted_any:
        print("ERR_EMPTY_TABLE: Tidak ditemukan teks atau tabel yang dapat diekstrak dari PDF.", file=sys.stderr)
        sys.exit(3)

    wb.remove(default_sheet)
    wb.save(output_path)

if __name__ == "__main__":
    if len(sys.argv) != 4:
        print("Usage: pdf_converter.py <docx|xlsx> <input_pdf> <output_file>", file=sys.stderr)
        sys.exit(1)

    target_fmt = sys.argv[1].lower()
    in_pdf = sys.argv[2]
    out_file = sys.argv[3]

    try:
        if target_fmt == "docx":
            convert_to_docx(in_pdf, out_file)
        elif target_fmt == "xlsx":
            convert_to_xlsx(in_pdf, out_file)
        else:
            print("Format target tidak didukung.", file=sys.stderr)
            sys.exit(1)
    except SystemExit:
        raise
    except Exception as e:
        print(f"ERR_CONVERT: {str(e)}", file=sys.stderr)
        sys.exit(1)
