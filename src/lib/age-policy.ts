/**
 * Regra atual da verificação 18+ (cin_ocr_face), compartilhada pela tela e pelo servidor.
 *
 * AGE_SELFIE_REQUIRED = false (decisão do humano, 2026-12-07, ambiente de teste): basta o
 * documento ser aprovado (data de nascimento lida nas duas leituras do OCR e 18+). A selfie não é
 * pedida nem processada — uma selfie sozinha não mostra a data de nascimento, e coletar biometria
 * que não muda o resultado iria contra a minimização da LGPD.
 *
 * Para voltar a exigir documento + rosto conferindo, troque para true: a tela volta a mostrar a
 * câmera e o servidor volta a comparar os rostos.
 */
export const AGE_SELFIE_REQUIRED = false;
