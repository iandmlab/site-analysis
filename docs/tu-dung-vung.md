# Tự dựng dữ liệu cho khu của bạn

*English: [build-your-area.md](build-your-area.md)*

App đi kèm dữ liệu khu trung tâm TP.HCM. Bấm vào chỗ chưa có dữ liệu, app hiện thẻ **Khu này chưa có dữ liệu**. Trên Windows thẻ có nút dựng khu đó; trên macOS và Linux thẻ đưa lệnh. Hai cách làm cùng một việc. Mọi thứ chạy trên máy bạn, từ dữ liệu mở; không gửi gì lên mạng.

## Trên Windows: nút bấm

1. Bấm vào chỗ cần dựng trên bản đồ (hoặc *＋ Thêm vùng khác* rồi dời bản đồ tới đó).
2. Chọn cỡ vùng:
   - **11 × 11 km**: ô của lưới cố định chứa điểm của bạn. Khoảng 10–15 phút, tải khoảng 1,5 GB.
   - **Rộng hơn, 22 × 22 km**: ô đó và các ô kề phía đông, phía bắc, đông bắc. Khoảng 30–40 phút, tải 1 đến 2 GB.
3. Bấm **Dựng khu này**. Thẻ hiện bước đang làm, phần trăm và thời gian; với vùng rộng, phần trăm có thể đứng yên khoảng mười phút ở bước thứ tư. Trong lúc đó vẫn dùng app được, nhưng giữ cửa sổ khởi động mở.
4. Dựng xong thì vùng tự mở. Nếu dừng giữa chừng (mất mạng, đóng cửa sổ), mở lại app nếu cần, bấm đúng chỗ cũ, chọn đúng cỡ cũ rồi bấm nút lần nữa: phần đã tải vẫn giữ.

Lần dựng đầu còn tải Python 3.12 và thư viện vào `runtime\python` trong thư mục app (tải khoảng 150 MB, chiếm 500 MB, một đến hai phút). Không cài gì vào hệ thống, không đụng tới Python máy bạn đã có. Mỗi lúc chỉ dựng một vùng. Log đầy đủ ở `out\build.log`.

**Chọn cỡ nào?** Ô không chạy theo khu đất của bạn, nên hãy xem khu đất rơi vào đâu trong ô. Vùng rộng hơn có ích khi khu đất gần mép **đông hoặc bắc** của ô, và khi có sông hay công viên lớn vắt qua mép: mỗi hình được xếp vào ô chứa điểm giữa của khung bao hình đó, nên ô bên cạnh có thể thiếu (một ô quanh Wat Arun ở Bangkok không có sông Chao Phraya; vùng rộng hơn thì có). Gần mép **tây hoặc nam** thì vùng rộng hơn không giúp được: dùng lệnh với `--o 0.3`. Ở Việt Nam, chỉ phần nằm trong tỉnh của điểm được dựng.

Đã dựng ô đơn rồi mới dựng vùng rộng thì xoá thư mục của ô đơn trong `data\packs\`: chỗ các vùng chồng nhau, app mở vùng nhỏ nhất.

Phần còn lại của trang này nói về lệnh: cho macOS, Linux, hoặc Windows nếu bạn thích dùng cửa sổ lệnh.

## 1. Cài đặt (một lần)

Bạn đã có app (Node.js; Git không bắt buộc, xem [README](../README.vi.md)). Dựng dữ liệu cần thêm **Python 3.12**:

1. Cài **Python 3.12**. Nút tải trên python.org cho bản mới hơn, nên mở [trang Python 3.12.10](https://www.python.org/downloads/release/python-31210/) (bản 3.12 cuối còn file cài; các bản 3.12 sau chỉ có mã nguồn), lấy *Windows installer (64-bit)* hoặc file cài macOS. Windows: tích *Add python.exe to PATH*.
2. Mở cửa sổ lệnh trong thư mục app. Nếu app đang chạy thì đây là cửa sổ **thứ hai**: giữ nguyên cửa sổ đầu. Rồi cài thư viện:

```
py -3.12 -m pip install -r pipeline/requirements.txt
```

File này ghi đúng phiên bản từng thư viện, là bộ đã chạy trọn một lần dựng. Nếu bạn đang dùng các thư viện đó cho việc khác với Python 3.12 thì cài vào một [môi trường ảo](https://docs.python.org/3.12/library/venv.html).

macOS / Linux: thay `py -3.12` bằng `python3.12` ở mọi lệnh trong trang này.

## 2. Dựng

Chọn một trong các lệnh sau, chạy trong cửa sổ lệnh đó, ở thư mục app. Trong app, nút *＋ Thêm vùng khác* ở thẻ chọn khu (hoặc bấm ra ngoài mọi vùng) hiện sẵn lệnh `--tam` cho tâm bản đồ (hoặc điểm vừa bấm) để chép (trên Windows thì hiện nút thay cho lệnh). Bản đồ hiện cả thế giới; chỗ app không dựng được dữ liệu thì thẻ báo vậy, không có nút và không có lệnh.

```
py -3.12 pipeline/run.py --tam 108.221,16.068          # ô lưới 0,1° (≈ 11 × 11 km) chứa điểm: kinh độ,vĩ độ
py -3.12 pipeline/run.py --tinh "Đà Nẵng" --o 0.1      # một ô 0,1° ở trung tâm tỉnh
py -3.12 pipeline/run.py --tinh "Đà Nẵng" --o 0.2      # 2 × 2 ô (≈ 22 × 22 km)
py -3.12 pipeline/run.py --tinh "Đà Nẵng"              # cả tỉnh (lớn: nhiều giờ, nhiều GB)
```

- `--tam` nhận điểm bạn vừa bấm, dạng kinh độ,vĩ độ; trên macOS và Linux thẻ trong app đưa sẵn. Tỉnh được tìm theo điểm.
- **Ngoài Việt Nam** chỉ dùng được `--tam`, với điểm trên đất liền ở bán cầu Bắc, từ 0,1° đến 109,5° Đông: `--tam 100.489,13.744` dựng ô ở Bangkok chứa Wat Arun, thành gói `data/packs/th/v2026.Q4-e1004n137`. Cả ô vuông được dựng, không cắt theo ranh nào.
- `--tinh` nhận tên tỉnh, thành phố có dấu hay không dấu ("Da Nang", "Thành phố Đà Nẵng"), theo sắp xếp hành chính 2025 (34 tỉnh). Gõ sai tên thì lệnh in danh sách đầy đủ.
- `--o` là cạnh ô vuông tính bằng độ, bội của 0,1.
- **Khu đất sát mép ô?** `--tam` dựng ô lưới cố định mà điểm rơi vào (mép ô nằm ở các số chẵn một phần mười độ: 108,2, 108,3 …), không phải ô vuông lấy điểm làm tâm, nên khu sát mép sẽ bị cụt ở đó. Thêm `--o 0.3` để dựng ô ấy cùng vòng ô bao quanh (9 ô ≈ 33 × 33 km, chạy lâu hơn nhiều). `--o 0.2` nhỏ hơn nhưng chỉ thêm các ô phía đông và phía bắc. Nếu đã dựng ô đơn thì xoá thư mục của nó trong `data/packs/`: chỗ các vùng chồng nhau, app mở vùng nhỏ nhất. Ở Việt Nam, chỉ phần nằm trong tỉnh của điểm được dựng.

Chạy xong bạn thấy dòng `gate: PASS …` và thư mục gói mới, ví dụ `data/packs/vn-dn/v2026.Q4-e1082n160`.

## 3. Mở trong app

Chạy `npm run dev` (hoặc tải lại trang nếu app đang mở). Vùng mới hiện trên bản đồ với viền cam và tên vùng, và trong ô *Vùng có dữ liệu trên máy* ở thẻ chọn khu (*Xem ↗* để tới vùng); bấm vào trong viền là app mở gói đó. Mở thẳng cũng được: `http://localhost:5178/?pack=/packs/vn-dn/v2026.Q4-e1082n160`.

Server AI (MCP) mỗi lần đọc một gói và không tự đổi. Muốn dùng vùng này ở đó, đặt `IANDMSITE_PACK` là đường dẫn đầy đủ của thư mục phiên bản ấy (thư mục có `manifest.json`): xem [README](../README.vi.md#dùng-kèm-ai-không-bắt-buộc).

## Sau khi cập nhật app

Cập nhật không tự dựng lại các vùng bạn đã dựng. Khi [CHANGELOG](../CHANGELOG.md) bảo dựng lại (bản hiện tại có), xoá hai thư mục của vùng cũ rồi chạy lại đúng lệnh cũ. Với ví dụ ở trên đó là `data/packs/vn-dn/v2026.Q4-e1082n160` và `data/work/vn-dn-e1082n160`. Giữ `data/work/src/`: các file tải nặng nằm ở đó. Nếu bạn cập nhật bằng cách tải lại ZIP thì các vùng vẫn nằm ở thư mục cũ.

## Thời gian và dung lượng (đo thật)

Một ô 0,1° ở Đà Nẵng (`--tam 108.25,15.95`, 06.12.2026, 16 luồng, cáp quang):

| Bước | Thời gian | Tải về / chiếm ổ |
|---|---|---|
| Danh sách tỉnh (chỉ lần đầu) | ≈ 25 s | — |
| M1 tải: dữ liệu vector Overture cho 1 ô | ≈ 3,5 phút | 15 MB |
| M1 tải: raster chiều cao tán (4 ô, mỗi ô ≈ 78 km) | ≈ 3 phút | 1,6 GB, giữ ở `data/work/src` |
| M1 tải: địa hình (2 ô 1°) | ≈ 5 s | 36 MB |
| M2 ghép (đọc chiều cao Google 2.5D qua mạng, gió) | 86 s | — |
| M3 kiểm + M3b lớp | 102 s | — |
| M4 đóng gói + cổng phát hành | 5 s | **gói 21,7 MB** |
| **Tổng** | **≈ 10–11 phút** (đo được 9 phút 10 giây khi đã có sẵn một ô raster) | file trung gian 45 MB |

Ô có 116.474 nhà: mức tin A (chiều cao đo) 15, B (ước) 66.200, C 50.259. Mở một khu đất 400 m của gói này trong app tải ≈ 11 MB, cắt ≈ 1,3 s.

Bằng nút bấm, lần dựng đầu trong thư mục mới, cùng máy, 26.12.2026: một ô ở Huế 14 phút 46 giây (148.793 nhà, gói 35 MB); vùng rộng hơn quanh Wat Arun ở Bangkok 28 phút 19 giây (801.543 nhà, 0,7 GB raster, gói 176 MB). Cũng vùng đó các lần trước mất 35 và 39 phút. Máy hoặc mạng chậm hơn thì lâu hơn.

Ô thứ hai ở gần nhanh hơn: ô raster (chiều cao tán phủ ≈ 78 km, địa hình 1°) dùng chung, giữ ở `data/work/src/`.

## Lệnh làm gì

| Bước | Làm | Lưu ở |
|---|---|---|
| M1 tải | ranh tỉnh (ngoài Việt Nam: ô vuông), rồi nhà, đường, cây xanh, mặt nước, địa điểm, sử dụng đất theo từng ô 0,1° từ Overture Maps; raster chiều cao tán, địa hình | `data/work/<phạm vi>/m1`, `data/work/src` |
| M2 ghép | ước chiều cao nhà từ Google Open Buildings 2.5D khi Overture không có; bề rộng đường; hoa gió (ERA5, 10 năm) | `m2` |
| M3 kiểm | sửa hình, bỏ trùng footprint, gán mức tin cho từng chiều cao | `m3` |
| M3b lớp | công năng nhà, công trình công cộng, cây, địa hình | `m3` |
| M4 đóng gói | GeoParquet + ô bản đồ + manifest, rồi cổng phát hành (khuôn dữ liệu + mã băm) | `data/packs/<id>/<phiên bản>` |

Chạy dở (mất mạng, tắt máy) thì chạy lại đúng lệnh cũ là tiếp. Gói không bao giờ bị ghi đè; muốn dựng lại thì xoá thư mục gói trong `data/packs/` và `data/work/<phạm vi>/` tương ứng.

## Giới hạn của nguồn

- **Overture gỡ mỗi bản sau khoảng 60 ngày.** Pipeline đọc bản đã kiểm khi bản đó còn, hết thì lấy bản mới nhất và báo; `manifest.json` của gói ghi bản đã dùng. Vùng bỏ dở lâu như vậy sẽ yêu cầu xoá thư mục `data/work/` của nó rồi chạy lại.
- **Độ phủ không đều.** Footprint lấy từ OpenStreetMap, Google, Microsoft qua Overture. Thành phố lớn phủ tốt; thị trấn, nông thôn ít footprint và rất ít chiều cao đo được, nên nhiều nhà mang mức tin B (ước) hoặc C.
- **Chiều cao ước từ Google Open Buildings 2.5D dừng ở năm 2023.** Nhà mới hơn không có số ước.
- **Tán cây** (Meta & WRI, 1 m) từ ảnh vệ tinh 2016 trở đi; **địa hình** là Copernicus GLO-30, mô hình bề mặt 30 m có cả nhà và cây (cao độ mặt đất là ước).
- **Ngoài Việt Nam, chiều cao tuỳ nơi.** Google Open Buildings 2.5D phủ châu Phi, Nam Á, Đông Nam Á và Mỹ Latinh, có chỗ hổng. Nơi Google không đo (ví dụ châu Âu) thì không tự điền: nhà không có chiều cao trong Overture để trống.
- **Ngoài Việt Nam, giờ và mùa khác đi.** Tấm Bóng đổ dùng giờ chuẩn của nơi đó quanh năm, không tính giờ mùa hè, và ghi rõ trên tấm. Tấm Hoa gió chia tháng 11–4 và tháng 5–10, thay cho mùa khô và mùa mưa của Việt Nam. Quy hoạch, Khu đặc biệt, Địa chính, Kích thước lô chưa có nguồn ngoài Việt Nam.
- **Gió** là ERA5 lưới 0,25° (≈ 28 km): một hoa gió đại diện cho cả một vùng rộng.
- **Địa danh** trong ô tìm kiếm chỉ chọn tay cho TP.HCM; nơi khác tìm được theo tên đường.
- **Phía đông 109,5° Đông** (đảo xa bờ) bị từ chối, như ở mọi phần của app.
- Ô nằm trên ranh tỉnh được cắt theo tỉnh; phía bên kia thì dựng theo tỉnh bên cạnh.
- Dựng gói cho việc thương mại: đọc [điều khoản Open-Meteo](https://open-meteo.com/en/terms) trước. Giấy phép từng nguồn: [DATA-LICENSE.md](../DATA-LICENSE.md).
