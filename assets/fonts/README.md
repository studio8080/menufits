# MenuFits国際書体 / International typefaces

各ファイルは Noto プロジェクトの書体を加工した SIL Open Font License 1.1 の派生版です。書体名を「MF …」に変更し、配布する WOFF2 と元の OFL 著作権・ライセンスを一緒に保管しています。「Source」の予約名を派生版の名前には使用していません。詳細な由来、固定版、入力と出力の SHA-256、配布サイズは manifest.json に記録しています。

- World Sans / World Serif: 拡張ラテン文字、ギリシャ文字、キリル文字。
- Japanese / Korean / Chinese Simplified / Chinese Traditional: 日本語のJIS X 0208等、現代ハングル、中国語のGB2312とBig5の代表的な範囲。書体専用の稀な文字や全ての異体字を含むわけではありません。指定した書体にない文字は他の書体または端末側の書体にフォールバックします。
- Arabic Sans / Arabic Naskh: アラビア文字。価格の左右位置・メニューのレイアウトは変更しません。特に右→左のメニューは横書きデザインでPDFの仕上がりをご確認ください。
- Devanagari / Thai: デーヴァナーガリー文字とタイ文字。

本文・対訳/補足に無料で選べます。既存の書体・Pro機能・料金は変更していません。新しい書体は文字の描画で使われる際に自サイトから読み込みます。入力した内容は書体ファイルのリクエストに含まれません。既存のGoogle Fontsを使う書体はこれまで通りです。

## 再現
元ファイルは manifest.json の source と sourceOfl から入手し、同じフォルダに <family>.ttf、<family>-OFL.txt、official-sources.json（family、url、license、ttfSha256 の配列）を用意。<family> は元 URL の ofl ディレクトリ名です。Python と fontTools 4.68.0、Brotli 1.2.1 で `python scripts/build-international-fonts.py <フォルダ>`。現有ファイルの書体名・cmap・ライセンス・出力ハッシュを再検証する場合は `--verify-existing` を追加します。
