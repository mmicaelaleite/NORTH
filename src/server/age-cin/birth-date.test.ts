import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ageOn, birthDateFromText, todayInBrazil } from "./birth-date";

const HOJE = { year: 2026, month: 12, day: 7 };

describe("A3.6 data de nascimento lida da CIN", () => {
  it("pega a data numérica logo depois do rótulo (CIN modelo oficial)", () => {
    const text =
      "CARTEIRA DE IDENTIDADE\nRegistro Geral - CPF\nData de Nascimento / Date of Birth Nacionalidade\n15 / 03 / 1990 Emissão / Issue\nDD / JAN / 2024\n";
    assert.deepEqual(birthDateFromText(text, HOJE), { year: 1990, month: 3, day: 15 });
  });

  it("aceita separadores lidos de jeitos diferentes pelo OCR", () => {
    for (const d of ["15/03/1990", "15.03.1990", "15-03-1990", "15 | 03 | 1990", "15 /03/ 1990"]) {
      assert.deepEqual(
        birthDateFromText(`Data de Nascimento ${d}`, HOJE),
        { year: 1990, month: 3, day: 15 },
        d,
      );
    }
  });

  it("sem rótulo legível: a data mais antiga do documento", () => {
    assert.deepEqual(birthDateFromText("01/02/2020 xx 05/06/1985 yy 10/10/2030", HOJE), {
      year: 1985,
      month: 6,
      day: 5,
    });
  });

  it("descarta datas impossíveis, futuras ou antes de 1900; nada → null", () => {
    assert.equal(birthDateFromText("Nascimento 31/02/1990", HOJE), null);
    assert.equal(birthDateFromText("Nascimento 01/13/1990", HOJE), null);
    assert.equal(birthDateFromText("Nascimento 01/01/2072", HOJE), null);
    assert.equal(birthDateFromText("Nascimento 01/01/1850", HOJE), null);
    assert.equal(birthDateFromText("Nascimento DD / MM / AAAA", HOJE), null);
    assert.equal(birthDateFromText("", HOJE), null);
  });

  it("idade completa respeita mês e dia (véspera e dia do aniversário de 18)", () => {
    assert.equal(ageOn({ year: 2008, month: 12, day: 8 }, HOJE), 17);
    assert.equal(ageOn({ year: 2008, month: 12, day: 7 }, HOJE), 18);
    assert.equal(ageOn({ year: 2008, month: 11, day: 30 }, HOJE), 18);
    assert.equal(ageOn({ year: 2009, month: 1, day: 1 }, HOJE), 17);
  });

  it("'hoje' é a data de Brasília (meia-noite UTC ainda é o dia anterior)", () => {
    assert.deepEqual(todayInBrazil(new Date("2026-12-08T02:00:00Z")), {
      year: 2026,
      month: 12,
      day: 7,
    });
  });
});
