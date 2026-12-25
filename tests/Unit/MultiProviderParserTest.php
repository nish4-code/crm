<?php

namespace Tests\Unit;

use App\Services\Parsers\ParserResolver;
use App\Services\Parsers\PlinNotificationParser;
use App\Services\Parsers\YapeNotificationParser;
use App\Services\Reconciliation\AliasNormalizer;
use PHPUnit\Framework\TestCase;

class MultiProviderParserTest extends TestCase
{
    private ParserResolver $resolver;

    protected function setUp(): void
    {
        parent::setUp();
        $normalizer = new AliasNormalizer;
        $this->resolver = new ParserResolver(
            new YapeNotificationParser($normalizer),
            new PlinNotificationParser($normalizer),
            $normalizer,
        );
    }

    public function test_parses_plin_notification(): void
    {
        $parser = $this->resolver->resolve('plin');
        $result = $parser->parse(
            'Plin recibido',
            'Recibiste un Plin de Ana Torres por S/ 45.50'
        );

        $this->assertTrue($result->isValid());
        $this->assertSame('Ana Torres', $result->pagadorRaw);
        $this->assertSame('ana torres', $result->pagadorNormalizado);
        $this->assertSame(4550, $result->montoCents);
    }

    public function test_parses_generic_bank_notification(): void
    {
        $parser = $this->resolver->resolve('bcp');
        $result = $parser->parse(
            'Transferencia recibida',
            'Recibiste una transferencia de Juan Perez por S/ 120.00'
        );

        $this->assertTrue($result->isValid());
        $this->assertSame('Juan Perez', $result->pagadorRaw);
        $this->assertSame('juan perez', $result->pagadorNormalizado);
        $this->assertSame(12000, $result->montoCents);
    }
}
