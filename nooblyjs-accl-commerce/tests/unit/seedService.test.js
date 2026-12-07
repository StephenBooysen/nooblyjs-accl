/**
 * Unit tests for SeedService (matches the current service contract).
 */

const bcrypt = require('bcryptjs');
const SeedService = require('../../src/ecommerce/services/seedService');

describe('SeedService', () => {
  let seedService;
  let mockServices;
  const savedEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.COMMERCE_ADMIN_EMAIL;
    delete process.env.COMMERCE_ADMIN_PASSWORD;

    mockServices = {
      dataServe: {
        jsonFind: jest.fn(),
        jsonFindByCriteria: jest.fn(),
        add: jest.fn(),
        remove: jest.fn()
      },
      logger: {
        info: jest.fn(),
        error: jest.fn()
      },
      search: {
        addToIndex: jest.fn()
      }
    };

    seedService = new SeedService(mockServices);
    seedService.productService = { createProduct: jest.fn().mockResolvedValue({ name: 'p' }) };
  });

  afterAll(() => {
    process.env = savedEnv;
  });

  describe('createAdminUser', () => {
    it('creates the admin user when none exists', async () => {
      process.env.COMMERCE_ADMIN_PASSWORD = 'test-password';
      mockServices.dataServe.jsonFindByCriteria.mockResolvedValue([]);
      mockServices.dataServe.add.mockResolvedValue('admin-id-123');

      await seedService.createAdminUser();

      expect(mockServices.dataServe.add).toHaveBeenCalledWith('users', expect.objectContaining({
        email: 'admin@ecommerce.com',
        isAdmin: true,
        status: 'active'
      }));
      expect(mockServices.logger.info).toHaveBeenCalledWith(
        expect.stringContaining('Admin user created')
      );
    });

    it('uses COMMERCE_ADMIN_EMAIL and COMMERCE_ADMIN_PASSWORD when set', async () => {
      process.env.COMMERCE_ADMIN_EMAIL = 'owner@example.test';
      process.env.COMMERCE_ADMIN_PASSWORD = 'correct-horse-battery';
      mockServices.dataServe.jsonFindByCriteria.mockResolvedValue([]);
      mockServices.dataServe.add.mockResolvedValue('admin-id-123');

      await seedService.createAdminUser();

      const user = mockServices.dataServe.add.mock.calls[0][1];
      expect(user.email).toBe('owner@example.test');
      expect(await bcrypt.compare('correct-horse-battery', user.password)).toBe(true);
    });

    it('creates no admin and logs no password when COMMERCE_ADMIN_PASSWORD is unset', async () => {
      mockServices.dataServe.jsonFindByCriteria.mockResolvedValue([]);

      await seedService.createAdminUser();

      expect(mockServices.dataServe.add).not.toHaveBeenCalled();
      expect(mockServices.logger.error).toHaveBeenCalledWith(
        expect.stringContaining('COMMERCE_ADMIN_PASSWORD is not set')
      );
      const logged = JSON.stringify([mockServices.logger.info.mock.calls, mockServices.logger.error.mock.calls]);
      expect(logged).not.toContain('admin123');
    });

    it('skips creation if an admin already exists', async () => {
      mockServices.dataServe.jsonFindByCriteria.mockResolvedValue([{ id: 'existing-admin' }]);

      await seedService.createAdminUser();

      expect(mockServices.dataServe.add).not.toHaveBeenCalled();
      expect(mockServices.logger.info).toHaveBeenCalledWith('Admin user already exists');
    });
  });

  describe('seedSampleProducts', () => {
    it('creates every sample product through the product service', async () => {
      await seedService.seedSampleProducts();

      expect(seedService.productService.createProduct).toHaveBeenCalledTimes(
        seedService.getSampleProducts().length
      );
      expect(mockServices.logger.info).toHaveBeenCalledWith(
        'Sample products seeded successfully'
      );
    });

    it('logs a failing product and carries on with the rest', async () => {
      const error = new Error('Database error');
      seedService.productService.createProduct = jest.fn().mockRejectedValue(error);

      await expect(seedService.seedSampleProducts()).resolves.toBeUndefined();
      expect(mockServices.logger.error).toHaveBeenCalledWith(
        expect.stringContaining('Error creating sample product'), error
      );
    });
  });

  describe('seedContent', () => {
    it('creates sample content', async () => {
      mockServices.dataServe.add.mockResolvedValue('content-id-123');

      await seedService.seedContent();

      expect(mockServices.dataServe.add).toHaveBeenCalled();
      expect(mockServices.logger.info).toHaveBeenCalledWith(
        expect.stringContaining('Sample content seeded successfully')
      );
    });
  });

  describe('getSeedingStatus', () => {
    it('returns the count of each seeded container', async () => {
      mockServices.dataServe.jsonFind
        .mockResolvedValueOnce([{ id: '1' }, { id: '2' }]) // products
        .mockResolvedValueOnce([{ id: '1' }]) // categories
        .mockResolvedValueOnce([{ id: '1' }]); // users

      const status = await seedService.getSeedingStatus();

      expect(status).toEqual({ products: 2, categories: 1, users: 1 });
    });
  });
});
