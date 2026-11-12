package com.acaogames.backend.service.whatsapp;

import java.util.Optional;

public final class WhatsAppPhoneFormatter {

    private WhatsAppPhoneFormatter() {
    }

    public static Optional<String> normalizeBrazilianPhone(String rawPhone) {
        if (rawPhone == null) {
            return Optional.empty();
        }

        String digits = rawPhone.replaceAll("\\D", "");
        if (digits.isEmpty()) {
            return Optional.empty();
        }

        if (digits.startsWith("00") && digits.length() > 12) {
            digits = digits.substring(2);
        }

        if (digits.startsWith("0") && (digits.length() == 11 || digits.length() == 12)) {
            digits = digits.substring(1);
        }

        if (digits.length() == 10 || digits.length() == 11) {
            digits = "55" + digits;
        }

        if (!digits.matches("^55[1-9][0-9]\\d{8,9}$")) {
            return Optional.empty();
        }

        return Optional.of(digits);
    }
}
