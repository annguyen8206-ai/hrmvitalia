from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_ALIGN_VERTICAL
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "Tai_lieu_training_nhan_vien_HRM_Vitalia.docx"
LOGO = ROOT / "public" / "vitalia_logo_chu_trang.png"


BLUE = RGBColor(46, 116, 181)
DARK_BLUE = RGBColor(31, 77, 120)
INK = RGBColor(20, 29, 45)
MUTED = RGBColor(96, 105, 120)
LIGHT_BLUE = "E8EEF5"
LIGHT_GRAY = "F2F4F7"


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_margins(cell, top=80, start=120, bottom=80, end=120):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for m, v in {"top": top, "start": start, "bottom": bottom, "end": end}.items():
        node = tc_mar.find(qn(f"w:{m}"))
        if node is None:
            node = OxmlElement(f"w:{m}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(v))
        node.set(qn("w:type"), "dxa")


def set_table_width(table, widths):
    tbl = table._tbl
    tbl_pr = tbl.tblPr
    tbl_w = tbl_pr.find(qn("w:tblW"))
    if tbl_w is None:
        tbl_w = OxmlElement("w:tblW")
        tbl_pr.append(tbl_w)
    tbl_w.set(qn("w:w"), str(sum(widths)))
    tbl_w.set(qn("w:type"), "dxa")
    tbl_ind = tbl_pr.find(qn("w:tblInd"))
    if tbl_ind is None:
        tbl_ind = OxmlElement("w:tblInd")
        tbl_pr.append(tbl_ind)
    tbl_ind.set(qn("w:w"), "120")
    tbl_ind.set(qn("w:type"), "dxa")
    grid = tbl.tblGrid
    for child in list(grid):
        grid.remove(child)
    for width in widths:
        col = OxmlElement("w:gridCol")
        col.set(qn("w:w"), str(width))
        grid.append(col)
    for row in table.rows:
        for cell, width in zip(row.cells, widths):
            cell.width = width
            tc_pr = cell._tc.get_or_add_tcPr()
            tc_w = tc_pr.find(qn("w:tcW"))
            if tc_w is None:
                tc_w = OxmlElement("w:tcW")
                tc_pr.append(tc_w)
            tc_w.set(qn("w:w"), str(width))
            tc_w.set(qn("w:type"), "dxa")
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            set_cell_margins(cell)


def set_font(run, size=None, color=None, bold=None, italic=None):
    run.font.name = "Calibri"
    run._element.rPr.rFonts.set(qn("w:ascii"), "Calibri")
    run._element.rPr.rFonts.set(qn("w:hAnsi"), "Calibri")
    if size is not None:
        run.font.size = Pt(size)
    if color is not None:
        run.font.color.rgb = color
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic


def style_doc(doc):
    section = doc.sections[0]
    section.page_width = Inches(8.5)
    section.page_height = Inches(11)
    section.top_margin = Inches(1)
    section.bottom_margin = Inches(1)
    section.left_margin = Inches(1)
    section.right_margin = Inches(1)
    section.header_distance = Inches(0.492)
    section.footer_distance = Inches(0.492)

    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Calibri"
    normal._element.rPr.rFonts.set(qn("w:ascii"), "Calibri")
    normal._element.rPr.rFonts.set(qn("w:hAnsi"), "Calibri")
    normal.font.size = Pt(11)
    normal.font.color.rgb = INK
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.25

    for name, size, color, before, after in [
        ("Heading 1", 16, BLUE, 18, 10),
        ("Heading 2", 13, BLUE, 14, 7),
        ("Heading 3", 12, DARK_BLUE, 10, 5),
    ]:
        st = styles[name]
        st.font.name = "Calibri"
        st._element.rPr.rFonts.set(qn("w:ascii"), "Calibri")
        st._element.rPr.rFonts.set(qn("w:hAnsi"), "Calibri")
        st.font.size = Pt(size)
        st.font.color.rgb = color
        st.font.bold = True
        st.paragraph_format.space_before = Pt(before)
        st.paragraph_format.space_after = Pt(after)
        st.paragraph_format.line_spacing = 1.25


def add_header_footer(doc):
    section = doc.sections[0]
    header = section.header
    p = header.paragraphs[0]
    p.text = ""
    run = p.add_run("Vitalia HRM | Tài liệu training nhân viên")
    set_font(run, size=9, color=MUTED, bold=True)
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT

    footer = section.footer
    p = footer.paragraphs[0]
    p.text = ""
    run = p.add_run("Lưu hành nội bộ - Không chia sẻ tài khoản hoặc ảnh chấm công cho người khác")
    set_font(run, size=9, color=MUTED)
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER


def add_title_page(doc):
    if LOGO.exists():
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.add_run().add_picture(str(LOGO), width=Inches(2.2))
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(14)
    p.paragraph_format.space_after = Pt(4)
    r = p.add_run("TÀI LIỆU TRAINING HRM")
    set_font(r, size=24, color=INK, bold=True)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("Hướng dẫn sử dụng hệ thống nhân sự Vitalia cho toàn công ty")
    set_font(r, size=13, color=MUTED)

    meta = doc.add_table(rows=4, cols=2)
    meta.style = "Table Grid"
    rows = [
        ("Đối tượng", "Toàn bộ nhân viên, trưởng phòng, bộ phận HR và Ban giám đốc"),
        ("Phạm vi", "Đăng nhập, kích hoạt tài khoản, chấm công, nghỉ phép, tăng ca, thông báo, bảo mật"),
        ("Phiên bản", "Bản training nội bộ - 16/06/2026"),
        ("Kênh hỗ trợ", "Liên hệ HR nếu không đăng nhập được, sai dữ liệu cá nhân hoặc cần duyệt thiết bị chấm công"),
    ]
    for row, (label, value) in zip(meta.rows, rows):
        set_cell_shading(row.cells[0], LIGHT_BLUE)
        row.cells[0].text = label
        row.cells[1].text = value
        for cell in row.cells:
            set_cell_margins(cell)
            for para in cell.paragraphs:
                para.paragraph_format.space_after = Pt(2)
                for run in para.runs:
                    set_font(run, size=10.5, bold=(cell is row.cells[0]))
    set_table_width(meta, [2700, 6660])

    add_callout(
        doc,
        "Thông điệp chính",
        "Mỗi nhân viên tự quản lý tài khoản của mình, chấm công bằng thiết bị đã đăng ký và theo dõi các đơn từ trên HRM. Dữ liệu trên hệ thống là căn cứ để HR kiểm tra, đối chiếu và xử lý nghiệp vụ.",
    )


def add_callout(doc, title, body):
    table = doc.add_table(rows=1, cols=1)
    table.style = "Table Grid"
    cell = table.cell(0, 0)
    set_cell_shading(cell, LIGHT_GRAY)
    set_cell_margins(cell, top=140, bottom=140, start=180, end=180)
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(3)
    r = p.add_run(title)
    set_font(r, size=11, color=DARK_BLUE, bold=True)
    p = cell.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    r = p.add_run(body)
    set_font(r, size=10.5, color=INK)
    set_table_width(table, [9360])


def add_bullets(doc, items):
    for item in items:
        p = doc.add_paragraph(style="List Bullet")
        p.paragraph_format.left_indent = Inches(0.375)
        p.paragraph_format.first_line_indent = Inches(-0.188)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.line_spacing = 1.25
        run = p.add_run(item)
        set_font(run, size=11)


def add_steps(doc, steps):
    for i, step in enumerate(steps, 1):
        p = doc.add_paragraph(style="List Number")
        p.paragraph_format.left_indent = Inches(0.375)
        p.paragraph_format.first_line_indent = Inches(-0.188)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.line_spacing = 1.25
        r = p.add_run(step)
        set_font(r, size=11)


def add_matrix(doc, headers, rows, widths):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = "Table Grid"
    for i, header in enumerate(headers):
        cell = table.rows[0].cells[i]
        cell.text = header
        set_cell_shading(cell, LIGHT_BLUE)
        set_cell_margins(cell)
        for p in cell.paragraphs:
            p.paragraph_format.space_after = Pt(0)
            for r in p.runs:
                set_font(r, size=10, color=DARK_BLUE, bold=True)
    for row_data in rows:
        row = table.add_row()
        for i, value in enumerate(row_data):
            cell = row.cells[i]
            cell.text = value
            set_cell_margins(cell)
            for p in cell.paragraphs:
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.line_spacing = 1.15
                for r in p.runs:
                    set_font(r, size=10)
    set_table_width(table, widths)
    return table


def build_doc():
    doc = Document()
    style_doc(doc)
    add_header_footer(doc)
    add_title_page(doc)

    doc.add_heading("1. Tổng quan hệ thống", level=1)
    add_bullets(doc, [
        "HRM là hệ thống nội bộ để quản lý thông tin nhân sự, chấm công, nghỉ phép, tăng ca, thông báo và đối chiếu lương.",
        "Mỗi nhân viên sử dụng mã nhân viên của mình để đăng nhập. Không dùng chung tài khoản.",
        "Dữ liệu chấm công và đơn từ cần được gửi đúng thời gian để HR và quản lý xử lý kịp.",
    ])

    doc.add_heading("2. Đăng nhập và kích hoạt tài khoản lần đầu", level=1)
    add_steps(doc, [
        "Mở trình duyệt Chrome/Safari và truy cập: https://hrm.vitaliahmd.com/login.html.",
        "Nhập mã nhân viên theo định dạng công ty cấp, ví dụ VT-0001.",
        "Nếu là lần đầu sử dụng, chọn Đặt mật khẩu lần đầu.",
        "Nhập mật khẩu mới, nhập lại mật khẩu để xác nhận.",
        "Sau khi hệ thống báo kích hoạt thành công, dùng mã nhân viên và mật khẩu vừa tạo để đăng nhập.",
    ])
    add_callout(doc, "Lưu ý bảo mật", "Không gửi mật khẩu qua Zalo, email hoặc nhờ người khác đăng nhập hộ. Nếu quên mật khẩu, liên hệ HR để reset.")

    doc.add_heading("3. Chấm công: Nhập vai / Xả vai", level=1)
    add_steps(doc, [
        "Đăng nhập tài khoản cá nhân trên điện thoại.",
        "Vào mục Nhập vai / Xả vai.",
        "Bấm Nhập vai khi bắt đầu làm việc hoặc Xả vai khi kết thúc ca.",
        "Hệ thống kiểm tra IP văn phòng, thiết bị đã đăng ký và trạng thái chấm công trong ngày.",
        "Khi hợp lệ, hệ thống mở camera trước để chụp selfie xác nhận.",
        "Sau khi gửi thành công, thông báo hoàn tất sẽ hiển thị trên màn hình.",
    ])
    add_matrix(
        doc,
        ["Tình huống", "Cách xử lý"],
        [
            ("Thiết bị chưa đăng ký", "Hệ thống gửi yêu cầu chờ HR duyệt. Nhân viên không cần gửi lại nhiều lần."),
            ("Không ở WiFi/IP văn phòng", "Hệ thống có thể từ chối chấm công. Liên hệ HR nếu có công tác hoặc sự cố mạng."),
            ("Camera không mở", "Mở bằng Chrome/Safari trực tiếp, cấp quyền camera, sau đó thử lại."),
            ("Quên Xả vai", "Báo HR/trưởng phòng để ghi nhận thủ công theo quy định."),
        ],
        [2600, 6760],
    )

    doc.add_heading("4. Nghỉ phép", level=1)
    add_steps(doc, [
        "Vào mục Nghỉ phép.",
        "Chọn từ ngày, đến ngày theo định dạng ngày/tháng/năm.",
        "Nếu nghỉ nửa ngày, chọn Buổi sáng (4 giờ đầu) hoặc Buổi chiều (4 giờ cuối).",
        "Nhập lý do rõ ràng và bấm Gửi đơn.",
        "Theo dõi trạng thái đơn trong danh sách Đơn nghỉ phép của tôi.",
    ])
    add_bullets(doc, [
        "Đơn ở trạng thái Chờ có thể hủy nếu gửi nhầm.",
        "Đơn đã duyệt hoặc từ chối cần liên hệ HR nếu muốn điều chỉnh.",
        "Nghỉ bệnh theo chế độ BHXH cần bổ sung giấy tờ y tế theo chính sách công ty.",
    ])

    doc.add_heading("5. Đăng ký tăng ca", level=1)
    add_steps(doc, [
        "Vào mục Tăng ca.",
        "Chọn ngày, khung giờ bắt đầu/kết thúc và nhập lý do.",
        "Bấm Gửi tăng ca.",
        "Theo dõi trạng thái đơn trong phần Đơn tăng ca của tôi.",
    ])
    add_callout(doc, "Nguyên tắc tính lương tăng ca", "Tiền tăng ca chỉ tính dựa trên đơn tăng ca đã được duyệt. Log chấm công không tự sinh tiền tăng ca nếu không có đơn được duyệt.")

    doc.add_heading("6. Thông báo nội bộ", level=1)
    add_bullets(doc, [
        "Nhân viên chỉ xem các thông báo gửi cho toàn công ty, phòng ban của mình hoặc cá nhân mình.",
        "Nhân viên không có quyền soạn/gửi thông báo.",
        "Ban giám đốc, trưởng phòng và HR có quyền gửi thông báo theo phạm vi được cấp.",
        "Thông báo liên quan đến nghỉ phép, tăng ca, hợp đồng hoặc lương nên được đọc kỹ trước khi phản hồi.",
    ])

    doc.add_heading("7. Lương và phản hồi lương", level=1)
    add_steps(doc, [
        "Vào mục Lương để xem bảng lương được HR gửi kiểm tra.",
        "Bấm Chi tiết để xem lương cơ bản, KPI, tăng ca, phụ cấp, bảo hiểm, thuế và các khoản khấu trừ.",
        "Nếu đúng, xác nhận theo hướng dẫn của HR.",
        "Nếu sai, gửi phản hồi rõ khoản sai và lý do để HR kiểm tra.",
    ])
    add_matrix(
        doc,
        ["Khoản mục", "Ý nghĩa"],
        [
            ("Gross", "Tổng thu nhập trước khấu trừ: lương theo công, KPI, tăng ca, phụ cấp, thưởng nếu có."),
            ("Khấu trừ", "BHXH/BHYT/BHTN, thuế TNCN, tạm ứng hoặc khoản trừ khác."),
            ("Thực nhận", "Số tiền dự kiến nhân viên nhận sau khi trừ các khoản bắt buộc và phát sinh."),
        ],
        [2200, 7160],
    )

    doc.add_heading("8. Trách nhiệm của nhân viên", level=1)
    add_bullets(doc, [
        "Tự bảo quản tài khoản, mật khẩu và thiết bị chấm công.",
        "Không nhờ người khác cầm điện thoại chấm công hộ.",
        "Kiểm tra thông tin cá nhân, hợp đồng, đơn từ và bảng lương định kỳ.",
        "Phản hồi cho HR khi phát hiện sai sót về chấm công, nghỉ phép, tăng ca hoặc lương.",
    ])

    doc.add_heading("9. Checklist sử dụng hằng ngày", level=1)
    add_matrix(
        doc,
        ["Việc cần làm", "Khi nào", "Ghi chú"],
        [
            ("Nhập vai", "Đầu ca", "Thực hiện tại văn phòng bằng thiết bị đã đăng ký."),
            ("Xả vai", "Cuối ca", "Không để thiếu log ra nếu ca làm đã kết thúc."),
            ("Kiểm tra thông báo", "Trong ngày", "Theo dõi các cập nhật từ HR/quản lý."),
            ("Gửi nghỉ phép/tăng ca", "Trước hoặc ngay khi phát sinh", "Gửi càng sớm càng dễ xử lý."),
            ("Kiểm tra lương", "Khi HR gửi bảng lương", "Phản hồi sai sót trước hạn chốt lương."),
        ],
        [2500, 1900, 4960],
    )

    doc.add_heading("10. Kênh hỗ trợ", level=1)
    add_bullets(doc, [
        "Lỗi đăng nhập, quên mật khẩu: liên hệ HR.",
        "Thiết bị chấm công chưa duyệt: liên hệ HR để kiểm tra yêu cầu thiết bị.",
        "Sai chấm công hoặc đơn từ: liên hệ trưởng phòng trước, sau đó HR xử lý nghiệp vụ.",
        "Sai thông tin lương: gửi phản hồi trong mục Lương hoặc liên hệ HR/kế toán theo quy trình nội bộ.",
    ])

    doc.save(OUT)
    return OUT


if __name__ == "__main__":
    print(build_doc())
