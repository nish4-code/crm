<?php

namespace Tests\Unit;

use App\Services\Parsers\YapeNotificationParser;
use App\Services\Reconciliation\AliasNormalizer;
use PHPUnit\Framework\TestCase;

class YapeNotificationParserTest extends TestCase
{
    private YapeNotificationParser $parser;

    protected function setUp(): void
    {
        parent::setUp();
        $this->parser = new YapeNotificationParser(new AliasNormalizer);
    }

    public function test_parses_standard_yape_notification_with_security_code(): void
    {
        $result = $this->parser->parse(
            'Confirmación de Pago',
            'Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 805'
        );

        $this->assertTrue($result->isValid());
        $this->assertSame('Adan Jur*', $result->pagadorRaw);
        $this->assertSame('adan jur*', $result->pagadorNormalizado);
        $this->assertSame(1000, $result->montoCents);
        $this->assertSame('805', $result->codigoSeguridad);
    }

    public function test_parses_truncated_yape_notification_without_security_code(): void
    {
        $result = $this->parser->parse(
            'Confirmación de Pago',
            'Nicolle Med* te envió un pago por S/ 20. El c...'
        );

        $this->assertTrue($result->isValid());
        $this->assertSame('Nicolle Med*', $result->pagadorRaw);
        $this->assertSame('nicolle med*', $result->pagadorNormalizado);
        $this->assertSame(2000, $result->montoCents);
        $this->assertNull($result->codigoSeguridad);
    }

    public function test_parses_amounts_with_decimals_and_thousands_in_integer_cents(): void
    {
        $withDecimals = $this->parser->parse(
            'Confirmación de Pago',
            'María Lóp* te envió un pago por S/ 70.50. El cód. de seguridad es: 123'
        );

        $this->assertTrue($withDecimals->isValid());
        $this->assertSame('maria lop*', $withDecimals->pagadorNormalizado);
        $this->assertSame(7050, $withDecimals->montoCents);

        $withThousands = $this->parser->parse(
            'Confirmación de Pago',
            'Carlos Per* te envió un pago por S/1,250.90. El cód. de seguridad es: 998'
        );

        $this->assertTrue($withThousands->isValid());
        $this->assertSame('carlos per*', $withThousands->pagadorNormalizado);
        $this->assertSame(125090, $withThousands->montoCents);
    }

    public function test_strips_leading_yape_prefix_from_payer_name(): void
    {
        $result = $this->parser->parse(
            'Confirmación de Pago',
            'Yape! Clinio Omar Rayme Huacho te envió un pago por S/ 0.10'
        );

        $this->assertTrue($result->isValid());
        $this->assertSame('Clinio Omar Rayme Huacho', $result->pagadorRaw);
        $this->assertSame('clinio omar rayme huacho', $result->pagadorNormalizado);
        $this->assertSame(10, $result->montoCents);
        $this->assertNull($result->codigoSeguridad);
    }

    public function test_returns_incomplete_result_for_promotional_or_invalid_text(): void
    {
        $promo = $this->parser->parse(
            'Promocion Yape',
            'Aprovecha tus descuentos en recargas hoy mismo'
        );

        $this->assertFalse($promo->isValid());
        $this->assertNull($promo->pagadorNormalizado);
        $this->assertNull($promo->montoCents);
    }
}
